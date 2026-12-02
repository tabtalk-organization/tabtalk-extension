import type { Person as PersonIdentity } from '@tabtalk/shared/models/account';
import type { ProfileTag } from '@tabtalk/shared/contracts/profiles';
import type { PresenceState } from '@tabtalk/shared/contracts/common';

export type Person = PersonIdentity & { bio?: string; tags?: ProfileTag[]; /** `undefined` is unknown (disconnected, not yet read or not a teammate); `offline` is known to have no live device. */ presence?: PresenceState; walletAddress?: string; walletVerified?: boolean };
/** `null` identifies a deleted account: retained chain records have no account association. */
export function personFor(people: Person[], id: string | null, fallback: string, deleted = fallback): Person {
  if (id === null) return { id: '', name: deleted, color: '#e9edf0', deleted: true };
  return people.find(person => person.id === id) ?? { id, name: fallback, color: '#e9edf0' };
}
