// Supabase Edge Function: passkey-register (WebAuthn Face ID / Touch ID / Windows Hello)
// Deploy with: supabase functions deploy passkey-register
// Required secrets (auto-injected by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
// Optional secret: WEBAUTHN_RP_ID (defaults to hostname of Origin, e.g. beauyolego.github.io)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from 'https://esm.sh/@simplewebauthn/server@13.1.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Authentification requise.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(supabaseUrl, serviceKey);

    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user || !user.email) {
      return new Response(JSON.stringify({ error: 'Session utilisateur invalide.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const origin = req.headers.get('origin') || 'https://beauyolego.github.io';
    const rpID = Deno.env.get('WEBAUTHN_RP_ID') || new URL(origin).hostname;
    const body = await req.json();

    if (body.step === 'options') {
      const { data: existing } = await adminClient
        .from('webauthn_credentials')
        .select('id, transports')
        .eq('user_id', user.id);

      const options = await generateRegistrationOptions({
        rpName: 'BetterBoostcamp ECE',
        rpID,
        userID: new TextEncoder().encode(user.id),
        userName: user.email,
        attestationType: 'none',
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'required',
        },
        excludeCredentials: (existing ?? []).map((c) => ({
          id: c.id,
          transports: c.transports ?? undefined,
        })),
      });

      await adminClient.from('webauthn_challenges').insert({
        user_id: user.id,
        email: user.email.toLowerCase(),
        challenge: options.challenge,
        kind: 'register',
      });

      return new Response(JSON.stringify({ options }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.step === 'verify') {
      const { data: challengeRow } = await adminClient
        .from('webauthn_challenges')
        .select('*')
        .eq('user_id', user.id)
        .eq('kind', 'register')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!challengeRow) {
        return new Response(JSON.stringify({ error: 'Challenge expiré. Recommence.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const verification = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: challengeRow.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return new Response(JSON.stringify({ error: 'Vérification biométrique refusée.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { credential } = verification.registrationInfo;
      await adminClient.from('webauthn_credentials').insert({
        id: credential.id,
        user_id: user.id,
        public_key: bytesToBase64Url(credential.publicKey),
        counter: credential.counter,
        device_name: String(body.deviceName || 'Mac / iPhone ECE').slice(0, 60),
        transports: credential.transports ?? [],
      });

      await adminClient.from('webauthn_challenges').delete().eq('id', challengeRow.id);

      return new Response(JSON.stringify({ verified: true, credentialId: credential.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Étape invalide.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Erreur serveur WebAuthn.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
