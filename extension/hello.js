// Windows Hello / Touch ID in the page (used by lock.html and options.html).
// The background script creates the challenge and checks the result.
const Hello = (() => {
  const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const fromB64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
  const ask = () => chrome.runtime.sendMessage({ type: 'helloChallenge' });

  return {
    available: async () =>
      !!window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(),

    // Returns what the background needs to remember this device; throws if cancelled
    async create() {
      const { challenge } = await ask();
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: fromB64(challenge),
        rp: { name: 'Profile Lock' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Profile Lock', displayName: 'Profile Lock' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      } });
      return {
        id: toB64(cred.rawId),
        publicKey: toB64(cred.response.getPublicKey()),
        alg: cred.response.getPublicKeyAlgorithm(),
      };
    },

    // Shows the Windows Hello / Touch ID prompt; throws if cancelled
    async sign() {
      const { challenge, id } = await ask();
      const cred = await navigator.credentials.get({ publicKey: {
        challenge: fromB64(challenge),
        userVerification: 'required',
        allowCredentials: [{ type: 'public-key', id: fromB64(id), transports: ['internal'] }],
      } });
      return {
        clientData: toB64(cred.response.clientDataJSON),
        authData: toB64(cred.response.authenticatorData),
        signature: toB64(cred.response.signature),
      };
    },
  };
})();
