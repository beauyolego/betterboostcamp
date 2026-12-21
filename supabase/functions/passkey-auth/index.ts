// Supabase Edge Function: passkey-auth (1-click Face ID / Touch ID login & Dev step-up verification)
// Deploy with: supabase functions deploy passkey-auth --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from 'https://esm.sh/@simplewebauthn/server@13.1.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const origin = req.headers.get('origin') || 'https://beauyolego.github.io';
    const rpID = Deno.env.get('WEBAUTHN_RP_ID') || new URL(origin).hostname;
    const body = await req.json();
    const cleanEmail = String(body.email || '').trim().toLowerCase();

    if (body.step === 'options') {
      let allowCredentials: Array<{ id: string; transports?: string[] }> = [];
      let targetUserId: string | null = null;

      if (cleanEmail) {
        const { data: prof } = await adminClient
          .from('profiles')
          .select('id')
          .eq('email', cleanEmail)
          .maybeSingle();

        if (prof) {
          targetUserId = prof.id;
          const { data: creds } = await adminClient
            .from('webauthn_credentials')
            .select('id, transports')
            .eq('user_id', prof.id);
          allowCredentials = (creds ?? []).map((c) => ({
            id: c.id,
            transports: c.transports ?? undefined,
          }));
        }
      }

      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: 'required',
        allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
      });

      const { data: inserted } = await adminClient
        .from('webauthn_challenges')
        .insert({
          user_id: targetUserId,
          email: cleanEmail || null,
          challenge: options.challenge,
          kind: 'authenticate',
        })
        .select('id')
        .single();

      return new Response(JSON.stringify({ options, challengeId: inserted?.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.step === 'verify') {
      const credentialId = String(body.response?.id || '');
      const { data: cred } = await adminClient
        .from('webauthn_credentials')
        .select('*')
        .eq('id', credentialId)
        .maybeSingle();

      if (!cred) {
        return new Response(JSON.stringify({ error: 'Clé d’accès introuvable sur ce compte.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: challengeRow } = await adminClient
        .from('webauthn_challenges')
        .select('*')
        .eq('id', body.challengeId)
        .eq('kind', 'authenticate')
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();

      if (!challengeRow) {
        return new Response(JSON.stringify({ error: 'Challenge expiré. Recommence.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const verification = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: challengeRow.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: cred.id,
          publicKey: base64UrlToBytes(cred.public_key),
          counter: Number(cred.counter),
          transports: cred.transports ?? [],
        },
      });

      if (!verification.verified) {
        return new Response(JSON.stringify({ error: 'Signature biométrique invalide.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient
        .from('webauthn_credentials')
        .update({
          counter: verification.authenticationInfo.newCounter,
          last_used_at: new Date().toISOString(),
        })
        .eq('id', cred.id);

      await adminClient.from('webauthn_challenges').delete().eq('id', challengeRow.id);

      // Step-up only mode (for Dev Console Touch ID lock)
      if (body.stepUpOnly) {
        return new Response(JSON.stringify({ verified: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Mint a real magiclink token_hash so the client establishes a signed Supabase JWT session
      const { data: prof } = await adminClient
        .from('profiles')
        .select('email')
        .eq('id', cred.user_id)
        .single();

      const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: prof.email,
      });

      if (linkErr || !linkData?.properties?.hashed_token) {
        return new Response(JSON.stringify({ error: 'Impossible d’ouvrir la session.' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          verified: true,
          email: prof.email,
          tokenHash: linkData.properties.hashed_token,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Étape invalide.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Erreur serveur Passkey.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
