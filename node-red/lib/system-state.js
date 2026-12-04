'use strict';

// Projection only: all decisions and command correlation remain in the flow.
class SystemState {
  constructor({ clock = Date.now, historyLimit = 500, commandLimit = 2000 } = {}) {
    this.clock = clock;
    this.historyLimit = historyLimit;
    this.commandLimit = commandLimit;
    this.startedAt = clock();
    this.sequence = 0;
    this.accountedAt = this.startedAt;
    this.broker = null;
    this.verified = false;
    this.sessionId = null;
    this.revision = null;
    this.mode = null;
    this.sensor = null;
    this.sensorSessionId = null;
    this.sensorAt = null;
    this.statusAt = null;
    this.telemetryLost = false;
    this.desired = { light: null, ac: null };
    this.reported = { light: null, ac: null };
    this.pending = { light: null, ac: null };
    this.lastCommand = { light: null, ac: null };
    this.alerts = new Map();
    this.history = { sensor: [], device: [], command: [], system: [] };
    this.commands = new Map();
    this.totals = { telemetry: 0, commands: 0, auto: 0, manual: 0,
      confirmed: 0, timeout: 0, rejected: 0, superseded: 0, lateAck: 0,
      latencyCount: 0, latencySumMs: 0, latencyMinMs: null, latencyMaxMs: null };
    this.devices = {
      light: { changes: 0, onMs: 0, offMs: 0 },
      ac: { changes: 0, onMs: 0, offMs: 0 }
    };
    this.deviceObserved = { light: false, ac: false };
  }

  account(now) {
    const elapsed = Math.max(0, now - this.accountedAt);
    if (this.broker === true && this.verified && !this.telemetryLost) {
      for (const device of ['light', 'ac']) {
        if (this.reported[device] === 'ON') this.devices[device].onMs += elapsed;
        if (this.reported[device] === 'OFF') this.devices[device].offMs += elapsed;
      }
    }
    this.accountedAt = Math.max(this.accountedAt, now);
  }

  record(group, fields, now, out) {
    const record = { timestamp: new Date(now).toISOString(), sequence: ++this.sequence, ...fields };
    this.history[group].push(record);
    if (this.history[group].length > this.historyLimit) this.history[group].shift();
    out.push({ group, record });
  }

  alert(code, active, details, now, out) {
    const previous = this.alerts.get(code);
    if (active && !previous) {
      const alert = { code, active: true, since: new Date(now).toISOString(), details };
      this.alerts.set(code, alert);
      this.record('system', { event: 'alert_activated', sessionId: this.sessionId, ...alert }, now, out);
    } else if (!active && previous) {
      this.alerts.delete(code);
      this.record('system', { event: 'alert_resolved', sessionId: this.sessionId, code, active: false,
        since: previous.since, details }, now, out);
    }
  }

  ingest(kind, data) {
    const now = this.clock();
    this.account(now);
    const out = [];
    if (kind === 'connection') {
      const connected = data === 'connected';
      if (this.broker !== connected) {
        this.broker = connected;
        if (!connected) this.verified = false;
        this.record('system', { event: connected ? 'mqtt_connected' : 'mqtt_disconnected' }, now, out);
      }
      this.alert('mqtt_disconnected', !connected, null, now, out);
      if (!connected) this.alert('device_unverified', true, null, now, out);
    } else if (kind === 'mode' && ['AUTO', 'MANUAL'].includes(data)) {
      if (this.mode !== data) {
        this.mode = data;
        this.record('system', { event: 'mode_changed', mode: data }, now, out);
      }
    } else if (kind === 'watchdog') {
      this.telemetryLost = Boolean(data.active);
      this.alert('telemetry_lost', Boolean(data.active), null, now, out);
    } else if (kind === 'invalid_telemetry') {
      this.alert('invalid_telemetry', true, null, now, out);
    } else if (kind === 'telemetry') {
      if (!this.verified || this.broker !== true || !data || data.sessionId !== this.sessionId ||
          !Number.isFinite(data.temperature) || data.temperature < -40 || data.temperature > 80 ||
          !Number.isFinite(data.humidity) || data.humidity < 0 || data.humidity > 100 ||
          !Number.isInteger(data.ldr) || data.ldr < 0 || data.ldr > 4095 ||
          !['HIGH', 'LOW'].includes(data.pir) ||
          !Number.isSafeInteger(data.revision) || data.revision < 0) return out;
      this.sensor = { temperature: data.temperature, humidity: data.humidity, ldr: data.ldr, pir: data.pir };
      this.sensorSessionId = data.sessionId;
      this.sensorAt = now;
      this.totals.telemetry++;
      this.record('sensor', { sessionId: data.sessionId, revision: data.revision, ...this.sensor }, now, out);
      this.telemetryLost = false;
      this.alert('telemetry_lost', false, null, now, out);
      this.alert('invalid_telemetry', false, null, now, out);
      this.alert('temperature_high', data.temperature > 30, { temperature: data.temperature }, now, out);
      this.alert('occupied_dark', data.pir === 'HIGH' && data.ldr > 2000, { ldr: data.ldr }, now, out);
    } else if (kind === 'control' && data && typeof data === 'object') {
      const wasVerified = this.verified && this.broker === true && !this.telemetryLost;
      const previousSession = this.sessionId;
      if (['device_unverified', 'sync_requested'].includes(data.event)) {
        this.verified = false;
        this.alert('device_unverified', true, null, now, out);
      }
      if (data.event === 'status' && data.verified === true && this.broker === true) {
        this.verified = true;
        this.sessionId = data.sessionId;
        this.revision = data.reportedRevision ?? data.revision;
        this.alert('device_unverified', false, null, now, out);
      }
      if (data.mode && ['AUTO', 'MANUAL'].includes(data.mode) && this.mode !== data.mode) {
        this.mode = data.mode;
        this.record('system', { event: 'mode_changed', mode: data.mode }, now, out);
      }
      if (data.desired) for (const d of ['light', 'ac'])
        if (['ON', 'OFF'].includes(data.desired[d])) this.desired[d] = data.desired[d];
      if (data.pending) for (const d of ['light', 'ac']) {
        const target = data.pending[d];
        if (!target) this.pending[d] = null;
        else if (!this.pending[d] || this.pending[d].command !== target)
          this.pending[d] = { command: target, commandId: null };
      }
      const staleAck = Number.isSafeInteger(data.revision) && Number.isSafeInteger(data.reportedRevision) &&
        data.revision < data.reportedRevision;
      if (data.reported && this.verified && !staleAck &&
          ['status', 'command_confirmed', 'command_rejected', 'pending_recovered'].includes(data.event)) {
        const sameSession = !data.sessionId || data.sessionId === this.sessionId;
        if (sameSession) {
          for (const d of ['light', 'ac']) {
            const next = data.reported[d];
            if (!['ON', 'OFF'].includes(next)) continue;
            this.deviceObserved[d] = true;
            const previous = this.reported[d];
            if (wasVerified && previousSession === this.sessionId && previous && previous !== next && this.statusAt !== null) {
              this.devices[d].changes++;
              this.record('device', { event: 'device_state_changed', sessionId: this.sessionId,
                device: d, from: previous, to: next }, now, out);
            }
            this.reported[d] = next;
          }
          this.statusAt = now;
          const revision = data.reportedRevision ?? data.revision;
          if (Number.isSafeInteger(revision)) this.revision = Math.max(this.revision ?? 0, revision);
          this.record('device', { event: 'device_state_reported', sessionId: this.sessionId,
            revision: this.revision, light: this.reported.light, ac: this.reported.ac }, now, out);
        }
      }
      this.command(data, now, out);
    }
    return out;
  }

  command(data, now, out) {
    const types = { command_created: 'created', command_confirmed: 'confirmed',
      pending_timeout: 'timeout', command_rejected: 'rejected',
      command_superseded: 'superseded', pending_recovered: 'late_ack' };
    const result = types[data.event];
    if (!result) return;
    const id = data.commandId;
    if (!id) {
      if (result === 'rejected') this.record('system', { event: data.event,
        reason: data.reason || null, device: data.device || null }, now, out);
      return;
    }
    let command = this.commands.get(id);
    if (result === 'created') {
      if (command) return;
      command = { commandId: id, device: data.device, command: data.command,
        source: data.source, sessionId: data.sessionId, issuedAt: data.issuedAt,
        recovery: Boolean(data.recovery), result: 'pending', seen: new Set() };
      this.commands.set(id, command);
      if (this.commands.size > this.commandLimit) this.commands.delete(this.commands.keys().next().value);
      this.totals.commands++;
      if (data.source === 'automation') this.totals.auto++;
      if (data.source === 'manual') this.totals.manual++;
      this.pending[data.device] = { commandId: id, command: data.command };
    } else if (!command || command.seen.has(result)) return;
    else {
      if (result === 'confirmed' && command.result !== 'pending') return;
      if (result === 'late_ack' && command.result !== 'timeout') return;
      if (result === 'timeout' && command.result !== 'pending') return;
      if (result === 'superseded' && !['pending', 'timeout'].includes(command.result)) return;
      if (result === 'rejected' && command.result !== 'pending') return;
      command.seen.add(result);
      if (!(result === 'superseded' && command.result === 'timeout')) command.result = result;
      if (result === 'confirmed') this.totals.confirmed++;
      if (result === 'timeout') this.totals.timeout++;
      if (result === 'rejected') this.totals.rejected++;
      if (result === 'superseded' && command.result === 'superseded') this.totals.superseded++;
      if (result === 'late_ack') this.totals.lateAck++;
      if (['confirmed', 'late_ack'].includes(result) && Number.isFinite(data.latencyMs) && data.latencyMs >= 0) {
        const ms = data.latencyMs;
        this.totals.latencyCount++;
        this.totals.latencySumMs += ms;
        this.totals.latencyMinMs = this.totals.latencyMinMs === null ? ms : Math.min(this.totals.latencyMinMs, ms);
        this.totals.latencyMaxMs = this.totals.latencyMaxMs === null ? ms : Math.max(this.totals.latencyMaxMs, ms);
      }
    }
    if (result !== 'created' && this.pending[command.device]?.commandId === id)
      this.pending[command.device] = null;
    this.lastCommand[command.device] = { commandId: id, command: command.command, source: command.source,
      result: command.result, issuedAt: command.issuedAt, confirmedAt: data.confirmedAt ?? null,
      latencyMs: data.latencyMs ?? null, sessionId: command.sessionId, recovery: command.recovery };
    if (result === 'timeout') this.alert(`command_timeout:${command.device}`, true, { commandId: id }, now, out);
    if (['confirmed', 'late_ack'].includes(result)) this.alert(`command_timeout:${command.device}`, false, { commandId: id }, now, out);
    this.record('command', { event: data.event, commandId: id, device: command.device,
      command: command.command, source: command.source, sessionId: command.sessionId,
      issuedAt: command.issuedAt, confirmedAt: data.confirmedAt ?? null, result,
      latencyMs: data.latencyMs ?? null, recovery: command.recovery }, now, out);
  }

  snapshot() {
    this.account(this.clock());
    const quality = this.broker === true && this.verified && !this.telemetryLost ? 'verified' : 'last_known';
    const state = (value) => value === null ? 'unknown' : quality;
    return structuredClone({
      timestamp: new Date(this.clock()).toISOString(), mode: this.mode,
      broker: this.broker, device: { verified: this.verified && this.broker === true,
        sessionId: this.sessionId, revision: this.revision,
        statusAt: this.statusAt === null ? null : new Date(this.statusAt).toISOString() },
      sensor: { value: this.sensor, quality: this.sensorSessionId === this.sessionId ?
        state(this.sensor) : (this.sensor ? 'last_known' : 'unknown'),
        receivedAt: this.sensorAt === null ? null : new Date(this.sensorAt).toISOString() },
      devices: Object.fromEntries(['light', 'ac'].map((d) => [d, {
        desired: this.desired[d], reported: this.reported[d], quality: state(this.reported[d]),
        pending: this.pending[d], lastCommand: this.lastCommand[d]
      }])),
      alerts: [...this.alerts.values()]
    });
  }

  statistics() {
    this.account(this.clock());
    const t = this.totals;
    return { since: new Date(this.startedAt).toISOString(), until: new Date(this.clock()).toISOString(),
      telemetry: t.telemetry, commands: t.commands, auto: t.auto, manual: t.manual,
      confirmed: t.confirmed, timeout: t.timeout, rejected: t.rejected,
      superseded: t.superseded, lateAck: t.lateAck,
      confirmationRate: t.commands ? t.confirmed / t.commands : null,
      latencyMs: { count: t.latencyCount, average: t.latencyCount ? t.latencySumMs / t.latencyCount : null,
        min: t.latencyMinMs, max: t.latencyMaxMs },
      devices: Object.fromEntries(['light', 'ac'].map((device) => [device,
        this.deviceObserved[device] ? { ...this.devices[device] } : { changes: null, onMs: null, offMs: null }])) };
  }

  recent({ group, from, to, limit = 100 } = {}) {
    const groups = group ? (this.history[group] ? [group] : []) : Object.keys(this.history);
    const start = from ? Date.parse(from) : -Infinity;
    const end = to ? Date.parse(to) : Infinity;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end) throw Error('Khoảng thời gian không hợp lệ');
    const size = Math.max(1, Math.min(this.historyLimit, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 100));
    return structuredClone(groups.flatMap((key) => this.history[key].map((record) => ({ group: key, ...record })))
      .filter((record) => { const ms = Date.parse(record.timestamp); return ms >= start && ms <= end; })
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp) || b.sequence - a.sequence).slice(0, size));
  }
}

module.exports = { SystemState };
