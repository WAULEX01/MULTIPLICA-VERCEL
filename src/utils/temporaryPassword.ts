// Sem 0/O, 1/l/I: a pessoa costuma digitar a partir de uma mensagem.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateTemporaryPassword(length = 10): string {
  const limit = 256 - (256 % ALPHABET.length);
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += ALPHABET[byte % ALPHABET.length];
    }
  }
  return out;
}

/** Só em memória, até fechar o app: permite enviar a credencial logo após criá-la. */
const issued = new Map<string, string>();
export const rememberTemporaryPassword = (personId: string, plain: string) => { issued.set(personId, plain); };
export const issuedTemporaryPassword = (personId: string) => issued.get(personId);

/**
 * O servidor nunca devolve senha ao aplicativo, então "sem senha aqui" não quer
 * dizer "sem senha no banco". Só quem ainda não tem usuário precisa de credencial.
 */
export const needsNewCredentials = (person: { username?: string }, role: string) => role !== 'Membro' && !person.username;

export const temporaryPasswordLine = (personId: string) => {
  const plain = issued.get(personId);
  return plain ? `🔑 *Senha Temporária:* \`${plain}\`` : '🔑 *Senha:* a que você já recebeu. Se não souber, peça para redefinir.';
};
