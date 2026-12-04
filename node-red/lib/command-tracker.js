'use strict';

const crypto = require('node:crypto');
const DEVICES = ['light', 'ac'];
const STATES = ['ON', 'OFF'];
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const validId = (value) => typeof value === 'string' && ID.test(value);

// This module owns command correlation only. Automation rules stay in Node-RED.
class CommandTracker {
  constructor({ clock = Date.now, randomId = () => crypto.randomUUID(), timeoutMs = 10000, sessionRequired = true } = {}) {
    this.clock = clock;
    this.randomId = randomId;
    this.timeoutMs = timeoutMs;
    this.sessionRequired = sessionRequired;
    this.sessionId = null;
    this.verified = false;
    this.challenge = null;
    this.expectedSession = null;
    this.retiredSessions = new Set();
    this.revision = -1;
    this.reported = { light: null, ac: null };
    this.desired = { light: null, ac: null };
    this.pending = { light: null, ac: null };
    this.lastTimedOut = { light: null, ac: null };
    this.recoveryUsed = { light: false, ac: false };
    this.events = [];
    this.ids = new Set();
  }

  event(type, fields = {}) {
    const event = { type, timestamp: new Date(this.clock()).toISOString(), ...fields };
    this.events.push(event);
    if (this.events.length > 100) this.events.shift();
    return event;
  }

  beginSync(expectedSession = null) {
    if (expectedSession !== null && !validId(expectedSession)) throw Error('SessionId không hợp lệ');
    this.verified = false;
    this.expectedSession = expectedSession;
    this.challenge = this.randomId();
    if (!validId(this.challenge)) throw Error('Định danh đồng bộ không hợp lệ');
    for (const device of DEVICES) {
      if (this.pending[device]) {
        this.event('command_superseded', { ...this.pending[device], reason: 'connection_lost' });
        this.pending[device] = null;
      }
    }
    return { type: 'sync', requestId: this.challenge };
  }

  snapshot(payload, retained = false) {
    if (!this.sessionRequired) {
      if (!payload || payload.type !== 'snapshot' ||
          !DEVICES.every((device) => STATES.includes(payload[device]))) return false;
      this.reported = { light: payload.light, ac: payload.ac };
      return true;
    }
    if (!payload || payload.type !== 'snapshot' || !validId(payload.sessionId) ||
        !Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
        !DEVICES.every((device) => STATES.includes(payload[device]))) return false;
    if (retained) return false;
    if (payload.requestId !== this.challenge || !this.challenge) return false;
    if (this.expectedSession && payload.sessionId !== this.expectedSession) return false;
    if (this.retiredSessions.has(payload.sessionId)) return false;
    if (payload.sessionId === this.sessionId && payload.revision < this.revision) return false;
    if (payload.sessionId === this.sessionId && payload.revision === this.revision &&
        DEVICES.some((device) => this.reported[device] !== null &&
          this.reported[device] !== payload[device])) return false;
    const changed = this.sessionId !== payload.sessionId;
    if (changed) {
      if (this.sessionId) {
        this.retiredSessions.add(this.sessionId);
        if (this.retiredSessions.size > 32) this.retiredSessions.delete(this.retiredSessions.values().next().value);
      }
      for (const device of DEVICES) {
        if (this.pending[device]) this.event('command_superseded', { ...this.pending[device], reason: 'session_changed' });
        this.pending[device] = null;
        this.lastTimedOut[device] = null;
      }
      this.sessionId = payload.sessionId;
      this.recoveryUsed = { light: false, ac: false };
      this.event('session_changed', { sessionId: payload.sessionId });
    }
    this.revision = payload.revision;
    this.reported = { light: payload.light, ac: payload.ac };
    this.verified = true;
    this.challenge = null;
    this.expectedSession = null;
    return true;
  }

  issue(device, command, source, recovery = false) {
    if (!DEVICES.includes(device) || !STATES.includes(command) || !['manual', 'automation'].includes(source))
      throw Error('Lệnh không hợp lệ');
    if (this.sessionRequired && (!this.verified || !this.sessionId)) {
      this.event('command_rejected', { device, command, source, reason: 'device_unverified' });
      return null;
    }
    if (source === 'automation' && !recovery && this.desired[device] === command &&
        (this.pending[device] || this.lastTimedOut[device] || this.reported[device] === command)) return null;
    const commandId = this.randomId();
    if (!validId(commandId) || this.ids.has(commandId)) throw Error('CommandId không hợp lệ hoặc trùng');
    this.ids.add(commandId);
    // UUIDs avoid reuse across restarts; retain a bounded in-memory collision guard.
    if (this.ids.size > 256) this.ids.delete(this.ids.values().next().value);
    const previous = this.pending[device];
    if (previous) this.event('command_superseded', { ...previous, reason: 'new_command' });
    if (this.lastTimedOut[device]) {
      this.event('command_superseded', { ...this.lastTimedOut[device], reason: 'new_command_after_timeout' });
      this.lastTimedOut[device] = null;
    }
    const pending = { commandId, sessionId: this.sessionId, device, command, source, issuedAt: this.clock() };
    if (!recovery) this.recoveryUsed[device] = false;
    this.pending[device] = pending;
    this.desired[device] = command;
    this.event('command_created', pending);
    return this.sessionRequired ? { commandId, sessionId: this.sessionId, device, command } : { commandId, device, command };
  }

  recoverAuto(device, target, { mode, telemetryAt, reportedAt } = {}) {
    const failed = this.lastTimedOut[device];
    const now = this.clock();
    if (!DEVICES.includes(device) || !STATES.includes(target) || !this.verified || mode !== 'AUTO' ||
        !Number.isFinite(telemetryAt) || now - telemetryAt < 0 || now - telemetryAt >= 30000 ||
        !Number.isFinite(reportedAt) || now - reportedAt < 0 || now - reportedAt >= 30000 ||
        !failed || failed.recoverable === false || failed.source !== 'automation' || failed.command !== target ||
        this.desired[device] !== target || this.reported[device] === target || this.recoveryUsed[device] ||
        this.pending[device]) return null;
    const result = this.issue(device, target, 'automation', true);
    this.recoveryUsed[device] = true;
    return result;
  }

  acknowledge(payload, retained = false) {
    this.expire(payload && DEVICES.includes(payload.device) ? payload.device : 'invalid');
    if (retained || !payload || payload.type !== 'ack' || !validId(payload.commandId) ||
        (this.sessionRequired && (payload.sessionId !== this.sessionId || !this.verified)) || !DEVICES.includes(payload.device) ||
        !STATES.includes(payload.command) || !['applied', 'rejected'].includes(payload.result) ||
        (this.sessionRequired && (!Number.isSafeInteger(payload.revision) || payload.revision < 0)) ||
        !DEVICES.every((device) => STATES.includes(payload[device])) ||
        (payload.result === 'applied' && payload[payload.device] !== payload.command))
      return false;
    const device = payload.device;
    const pending = this.pending[device];
    const timedOut = this.lastTimedOut[device];
    const candidate = pending && pending.commandId === payload.commandId ? pending :
      timedOut && timedOut.commandId === payload.commandId && !pending ? timedOut : null;
    if (!candidate || (this.sessionRequired && candidate.sessionId !== payload.sessionId) || candidate.command !== payload.command) return false;
    // An older ACK can still confirm its own command, but cannot roll reported state back.
    if (!this.sessionRequired) {
      this.reported[device] = payload[device];
    } else if (payload.revision > this.revision) {
      this.revision = payload.revision;
      this.reported = { light: payload.light, ac: payload.ac };
    }
    const late = candidate === timedOut;
    if (late) this.lastTimedOut[device] = null;
    else this.pending[device] = null;
    this.event(payload.result === 'rejected' ? 'command_rejected' : late ? 'late_ack' : 'command_confirmed', {
      ...candidate, confirmedAt: this.clock(), latencyMs: this.clock() - candidate.issuedAt, revision: payload.revision
    });
    return true;
  }

  expire(onlyDevice = null) {
    for (const device of DEVICES) {
      if (onlyDevice && device !== onlyDevice) continue;
      const pending = this.pending[device];
      if (pending && this.clock() - pending.issuedAt >= this.timeoutMs) {
        this.pending[device] = null;
        this.lastTimedOut[device] = pending;
        this.event('command_timeout', pending);
      }
    }
  }
}

module.exports = { CommandTracker, validId };
