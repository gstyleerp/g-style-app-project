/**
 * Action-based routing. Actions are registered per HTTP method:
 * GET for reads, POST for mutations.
 */
function Router_getActions() {
  // Built lazily: top-level code in .gs files runs in file load order, so other files' functions may not exist yet.
  return {
    GET: {
      'system.hello': SystemController_hello
    },
    POST: {}
  };
}

/**
 * Directory synchronization actions of the original Web App. They keep their names and return
 * the original JSON (without the { success, data, error } envelope) for compatibility with Monitors.
 */
function Router_getLegacyGetActions() {
  return {
    getTimestamps: DirectoryController_getTimestamps,
    getDirectoryData: DirectoryController_getDirectoryData,
    getBatchData: DirectoryController_getBatchData,
    getChangedData: DirectoryController_getChangedData
  };
}

function Router_handleGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var legacyActions = Router_getLegacyGetActions();
    var action = params.action || CONFIG.API.DEFAULT_GET_ACTION;
    if (Object.prototype.hasOwnProperty.call(legacyActions, action)) {
      return Router_dispatchLegacy(legacyActions[action], params);
    }
    return Router_dispatch(Router_getActions().GET, params.action, params);
  } catch (error) {
    return Response_fromError(error);
  }
}

function Router_dispatchLegacy(handler, params) {
  try {
    return Response_json(handler(params));
  } catch (error) {
    return Response_json({ status: 'error', message: error.toString() });
  }
}

function Router_handlePost(e) {
  try {
    var request = Router_parseJsonBody(e);
    // Monitor clients send a top-level token and expect a raw status response.
    var actions = {
      [CONFIG.REGISTRATION.SERVER.action]: RegistrationController_registerWarehouse,
      [CONFIG.REGISTRATION.DELETE.action]: RegistrationController_deleteWarehouseOperations
    };
    if (Object.prototype.hasOwnProperty.call(request, 'token') ||
        (typeof request.action === 'string' && Object.prototype.hasOwnProperty.call(actions, request.action))) {
      return RegistrationController_dispatch(request, actions);
    }
    return Router_dispatch(Router_getActions().POST, request.action, request.payload || {});
  } catch (error) {
    return Response_fromError(error);
  }
}

function Router_parseJsonBody(e) {
  var contents = e && e.postData && e.postData.contents;
  if (!contents) {
    throw new ApiError('BAD_REQUEST', 'Request body is empty');
  }
  var parsed;
  try {
    parsed = JSON.parse(contents);
  } catch (parseError) {
    throw new ApiError('BAD_REQUEST', 'Request body is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ApiError('BAD_REQUEST', 'Request body must be a JSON object');
  }
  return parsed;
}

function Router_dispatch(actions, action, input) {
  if (typeof action !== 'string' || !action) {
    throw new ApiError('BAD_REQUEST', 'Missing action');
  }
  if (!Object.prototype.hasOwnProperty.call(actions, action)) {
    throw new ApiError('UNKNOWN_ACTION', 'Unknown action: ' + action);
  }
  return Response_success(actions[action](input));
}
