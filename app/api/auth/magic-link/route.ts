import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthEmailRedirectTo } from '@/lib/authRedirect'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { isSameOriginRequest } from '@/lib/accountOnboarding'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )
}

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

// The anon client sends the email without exposing a generated token to the caller.
function getPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  if (!isConfigured()) {
    return NextResponse.json(
      { error: 'Email sign-in is not configured in this environment.' },
      { status: 503 }
    )
  }

  let body: { email?: unknown; next?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!body.email || typeof body.email !== 'string') {
    return NextResponse.json({ error: 'Email is required' }, { status: 400 })
  }

  const normalizedEmail = body.email.trim().toLowerCase()
  if (!EMAIL_RE.test(normalizedEmail)) {
    return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 })
  }
  const next = typeof body.next === 'string' ? safeRedirectPath(body.next) : '/dashboard'
  const emailRedirectTo = getAuthEmailRedirectTo(req, next)
  if (!emailRedirectTo) {
    return NextResponse.json({ error: 'Invalid authentication origin.' }, { status: 403 })
  }

  // Only registered account owners may receive a link. This is also why every
  // signInWithOtp call must set shouldCreateUser to false.
  const { data: account, error: lookupError } = await getAdminClient()
    .from('accounts')
    .select('owner_email')
    .eq('owner_email', normalizedEmail)
    .maybeSingle()

  if (lookupError) {
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
  if (!account) {
    return NextResponse.json(
      { error: 'No account found for this email. Please sign up first.' },
      { status: 404 }
    )
  }

  // The Magic Link email template must use {{ .ConfirmationURL }}. Supabase
  // verifies that one-time URL and returns the implicit session in a fragment
  // on this same-origin /signin URL, where the client exchanges it for cookies.
  const { error } = await getPublicClient().auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: false,
      emailRedirectTo,
    },
  })

  if (error) {
    if(error.status===429) return NextResponse.json({error:'Please wait before requesting another email.'},{status:429})
    return NextResponse.json({ error: 'Unable to send a sign-in link. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({ sent: true })
}
