/** Both Monitor actions require the shared token before any access to business data. */
function RegistrationController_dispatch(request, actions) {
  const diagnostic = { stage: 'authorization', startedAt: Date.now() };
  let id = null, authorized = false;
  try {
    const suppliedId = request.payload?.registrationRequestId;
    const token = RegistrationDiagnostics_diagnosticCall(diagnostic, 'authorization.properties', 'SCRIPT_PROPERTIES_READ_FAILED', function() {
      return PropertiesService.getScriptProperties().getProperty(CONFIG.REGISTRATION.SERVER.tokenProperty);
    });
    if (!token || request.token !== token) throw RegistrationDiagnostics_error('AUTH', 'Нет доступа к регистрации.');
    authorized = true;
    if (RegistrationDiagnostics_validRequestId(suppliedId) && suppliedId !== token) id = suppliedId;
    diagnostic.stage = 'action';
    if (typeof request.action !== 'string' || !Object.prototype.hasOwnProperty.call(actions, request.action)) {
      throw RegistrationDiagnostics_error('ACTION', 'Неизвестное действие.');
    }
    diagnostic.registrationRequestId = id;
    const result = actions[request.action](request.payload, diagnostic);
    const response = RegistrationDiagnostics_diagnosticCall(diagnostic, 'response', 'RESPONSE_BUILD_FAILED', function() {
      return Response_json(result);
    });
    if (result.status === 'error') RegistrationDiagnostics_postRefusal(diagnostic, id, result);
    return response;
  } catch (err) {
    RegistrationDiagnostics_noteException(diagnostic, diagnostic.stage, 'UNEXPECTED_REQUEST_FAILURE', err);
    const code = RegistrationDiagnostics_expectedErrorCode(err);
    const result = RegistrationDiagnostics_attachDiagnostic({ status: 'error', code: code || 'INVALID_REQUEST',
      message: code ? err.message : 'Некорректный регистрационный запрос.', terminal: false }, diagnostic);
    if (authorized && id) result.registrationRequestId = id;
    RegistrationDiagnostics_postRefusal(diagnostic, id, result);
    return Response_json(result);
  }
}

function RegistrationController_registerWarehouse(payload, diagnostic) {
  diagnostic.stage = 'admission';
  return RegistrationDiagnostics_attachDiagnostic(RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestCoordinator', 'REQUEST_COORDINATOR_FAILED', function() {
    return RegistrationRequestService_executeRequest(payload, diagnostic);
  }), diagnostic);
}

function RegistrationController_deleteWarehouseOperations(payload) {
  return DeletionService_execute(payload);
}
