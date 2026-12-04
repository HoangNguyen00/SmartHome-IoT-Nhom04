// Vue đã có trong dependency hiện hành; phục vụ bản trình duyệt cục bộ, không cần build.
const failed = error => {
  console.error('Không thể khởi tạo Dashboard',error);
  document.getElementById('startup-error').hidden = false;
};
try {
  const [{createApp},{default:state},{register}] = await Promise.all([
    import('./vendor/vue.esm-browser.prod.js'),import('./state.js'),import('./register.js')
  ]);
  const app = register(createApp(state));
  app.config.errorHandler = failed;
  app.mount('#app');
} catch (error) { failed(error); }
