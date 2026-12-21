function AuthService_publicEmployee({ accessToken, ...employee }) {
  return employee;
}

function AuthService_findUser(employees, token) {
  const matches = employees.data.filter(row => row.accessToken === token);
  if (matches.length !== 1 || matches[0].accessEnabled !== true ||
      matches[0].status !== CONFIG.EMPLOYEE_DIRECTORY.FILTER_KEY) {
    throw new ApiError(CONFIG.ERRORS.UNAUTHORIZED);
  }
  return AuthService_publicEmployee(matches[0]);
}

/** Authenticate against the same employee generation that sync will return. */
function AuthService_run(token, known, employeesOnly, handle) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new ApiError(CONFIG.ERRORS.UNAUTHORIZED);
  }
  return DirectoryService_withSnapshot(known, employeesOnly, context => {
    const { snapshot } = context;
    const cached = snapshot.active && !snapshot.active.includes('directoryEmployees')
      ? null : snapshot.records.directoryEmployees;
    // A cached denial may be stale after access is restored or a key is replaced.
    const checkEmployees = !cached || (known && known.directoryEmployees !== cached.timestamp);
    if (known || !cached) DirectoryService_prepare(context, known, checkEmployees);
    if (context.registry) {
      const entry = context.registry.directoryEmployees;
      if (!entry || entry.status === 'error') throw new Error('Employee directory unavailable');
      if (!cached || entry.timestamp !== cached.timestamp) {
        const employees = DirectoryService_loadAndCache(context, 'directoryEmployees');
        if (employees.status !== 'success') throw new Error('Employee directory unavailable');
        context.employees = employees;
      }
    }
    const current = context.employees || cached;
    if (!current) throw new Error('Employee directory unavailable');
    return handle(context, AuthService_findUser(current, token));
  });
}
