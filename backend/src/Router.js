function Router_handleGet(e) {
  return Router_respond(() => {
    const action = e?.parameter?.action || CONFIG.API.DEFAULT_GET_ACTION;
    if (action === 'system.hello') return SystemController_hello();
    throw new ApiError(CONFIG.ERRORS.UNKNOWN_ACTION);
  });
}

function Router_handlePost(e) {
  return Router_respond(() => {
    let request;
    try {
      request = JSON.parse(e?.postData?.contents);
    } catch (error) {
      throw new ApiError(CONFIG.ERRORS.INVALID_JSON);
    }
    const { action, payload = {} } = request || {};
    if (typeof action !== 'string' || !action.trim() ||
        !payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new ApiError(CONFIG.ERRORS.INVALID_REQUEST);
    }
    if (!['getUser', 'getTimestamps', 'syncDirectories'].includes(action)) {
      throw new ApiError(CONFIG.ERRORS.UNKNOWN_ACTION);
    }

    const known = action === 'syncDirectories'
      ? DirectoryController_parseTimestamps(payload.timestamps) : undefined;
    return AuthService_run(payload.accessToken, known, action === 'getUser', (context, user) => {
      switch (action) {
        case 'getUser':
          return { user };
        case 'getTimestamps':
          return DirectoryController_getTimestamps(context.snapshot);
        case 'syncDirectories':
          return DirectoryController_syncDirectories(context, known, user);
      }
    });
  });
}

function Router_respond(handle) {
  try {
    return Response_success(handle());
  } catch (error) {
    if (error instanceof ApiError) return Response_failure(error);
    console.error('Request failed');
    return Response_failure(CONFIG.ERRORS.INTERNAL_ERROR);
  }
}
