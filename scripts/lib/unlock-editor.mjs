/**
 * The editor stays behind the login gate until a customer session exists.
 * Browser checks are not logging in; they plant a fresh local session so the
 * gate opens before the page scripts run.
 */
export async function unlockEditor(page) {
  const now = Date.now()
  await page.addInitScript((session) => {
    localStorage.setItem('banner.session.v1', JSON.stringify(session))
  }, {
    accessToken: 'check-access',
    refreshToken: 'check-refresh',
    accessExpiresAt: now + 24 * 60 * 60 * 1000,
    refreshExpiresAt: now + 30 * 24 * 60 * 60 * 1000,
    customer: { id: 'check', phone: '13800138000', name: '检查' },
  })
}
