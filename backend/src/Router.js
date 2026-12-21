/** Read-only Web App. Directory responses use the frontend's status/items contract. */
function Router_handleGet(e) {
  const params = e?.parameter || {};
  const action = params.action || CONFIG.API.DEFAULT_GET_ACTION;
  try {
    switch (action) {
      case 'getTimestamps':
        return Response_json(DirectoryController_getTimestamps());
      case 'syncDirectories':
        return Response_json(DirectoryController_syncDirectories(params));
      case 'system.hello':
        return Response_success(SystemController_hello());
      default:
        return Response_failure('UNKNOWN_ACTION', 'Unknown action: ' + action);
    }
  } catch (error) {
    console.error(error.name);
    return Response_json({ status: 'error', message: 'Не удалось обработать запрос. Повторите попытку.' });
  }
}
