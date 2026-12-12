function SystemService_getHello() {
  return {
    message: 'Hello from Apps Script',
    timestamp: new Date().toISOString()
  };
}
