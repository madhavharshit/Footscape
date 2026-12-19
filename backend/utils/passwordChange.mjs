// Shared by the profile form and API. bcrypt limits input by bytes, not characters.
export function passwordChangeError({ currentPassword, newPassword, confirmPassword }, hasPassword) {
  if (hasPassword && (typeof currentPassword !== 'string' || !currentPassword)) {
    return { field: 'currentPassword', message: 'Enter your current password.' };
  }
  if (typeof newPassword !== 'string' || [...newPassword].length < 12 || new Set(newPassword.trim()).size < 2) {
    return { field: 'newPassword', message: 'Use at least 12 characters and avoid repeating a single character.' };
  }
  if (new TextEncoder().encode(newPassword).length > 72) {
    return { field: 'newPassword', message: 'Use a shorter password. The limit is 72 bytes.' };
  }
  if (hasPassword && currentPassword === newPassword) {
    return { field: 'newPassword', message: 'Choose a different password.' };
  }
  if (newPassword !== confirmPassword) {
    return { field: 'confirmPassword', message: 'The passwords don’t match.' };
  }
  return null;
}
