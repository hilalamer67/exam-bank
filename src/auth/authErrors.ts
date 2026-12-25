// ai-assisted: S-01, turns Supabase Auth errors into Hebrew messages.
export type AuthMode = 'signIn' | 'signUp'

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'המייל או הסיסמה שגויים.',
  email_not_confirmed: 'צריך לאשר את המייל לפני ההתחברות. בדקו את תיבת הדואר.',
  user_already_exists: 'כבר יש חשבון עם המייל הזה. נסו להתחבר.',
  email_exists: 'כבר יש חשבון עם המייל הזה. נסו להתחבר.',
  email_address_invalid: 'כתובת המייל לא תקינה.',
  weak_password: 'הסיסמה חלשה מדי. בחרו סיסמה ארוכה יותר.',
  over_request_rate_limit: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.',
  over_email_send_rate_limit: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.',
}

export function authErrorMessage(error: { code?: string; status?: number }, mode: AuthMode): string {
  const known = error.code && MESSAGES[error.code]
  if (known) return known
  // The database rejects a wrong join code, but Auth reports it as a plain 500,
  // and supabase-js drops the error code of every 5xx response.
  if (mode === 'signUp' && error.status === 500) {
    return 'ההרשמה נכשלה. בדקו שקוד ההצטרפות נכון ונסו שוב.'
  }
  return 'משהו השתבש. בדקו את החיבור לאינטרנט ונסו שוב.'
}
