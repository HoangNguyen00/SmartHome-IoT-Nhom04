const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const security = require('../../scripts/security-config');
const bcrypt = createRequire(path.resolve(__dirname, '../../node-red/package.json'))('bcryptjs');

test('Cấu hình xác thực: thiếu thì từ chối, tạo hash riêng và không ghi đè', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nhom04-auth-'));
  const previous = process.env.SMART_HOME_SECURITY_CONFIG;
  process.env.SMART_HOME_SECURITY_CONFIG = path.join(directory, 'security.json');
  t.after(() => {
    if (previous === undefined) delete process.env.SMART_HOME_SECURITY_CONFIG;
    else process.env.SMART_HOME_SECURITY_CONFIG = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  });
  assert.throws(() => security.load(), /Setup\.bat/);
  const input = { adminUser: 'admin-test', adminPassword: 'admin-password-123',
    userUser: 'user-test', userPassword: 'user-password-123' };
  await assert.rejects(security.create({ ...input, userPassword: input.adminPassword }));
  await assert.rejects(security.create({ ...input, userUser: input.adminUser }));
  await security.create(input);
  const contents = fs.readFileSync(process.env.SMART_HOME_SECURITY_CONFIG, 'utf8');
  assert.ok(!contents.includes(input.adminPassword) && !contents.includes(input.userPassword));
  const saved = security.load();
  assert.ok(await bcrypt.compare(input.adminPassword, saved.admin.hash));
  assert.ok(await bcrypt.compare(input.userPassword, saved.user.hash));
  assert.ok(!await bcrypt.compare(input.userPassword, saved.admin.hash));
  await assert.rejects(security.create(input), /EEXIST/);
  assert.equal(fs.readFileSync(process.env.SMART_HOME_SECURITY_CONFIG, 'utf8'), contents);
});

test('CLI nhận BOM và dữ liệu Unicode an toàn; lỗi JSON không lộ nội dung', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nhom04-auth-cli-'));
  try {
    const target = path.join(directory, 'security.json');
    const input = { adminUser:'admin-test', adminPassword:'Mật khẩu "quản trị" 123',
      userUser:'user-test', userPassword:'Mật khẩu người dùng 456' };
    const invoke = (mode, data) => spawnSync(process.execPath,
      [path.resolve(__dirname, '../../scripts/security-config.js'), mode],
      { input:data, encoding:'utf8', env:{...process.env,SMART_HOME_SECURITY_CONFIG:target} });
    const invalid = invoke('init-base64', '\ufeffkhông-phải-base64');
    assert.notEqual(invalid.status, 0);
    assert.ok(!invalid.stderr.includes('không-phải-base64'));
    assert.equal(fs.existsSync(target), false);
    const result = invoke('init-base64', '\ufeff'+Buffer.from(JSON.stringify(input),'utf8').toString('base64')+'\r\n');
    assert.equal(result.status, 0, result.stderr);
    const saved = JSON.parse(fs.readFileSync(target,'utf8'));
    assert.ok(bcrypt.compareSync(input.adminPassword,saved.admin.hash));
    assert.ok(bcrypt.compareSync(input.userPassword,saved.user.hash));
    assert.deepEqual(fs.readdirSync(directory), ['security.json']);
  } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});
