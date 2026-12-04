import type { CommandName,CommandArgs,CommandPayload,CommandResult } from '../../../runtime/transport/command-map';
import { type Favorites,type SiteInteraction } from '../../../domain/annotations/interaction';
import { type Attachment,type Draft,type Message } from '../../../domain/chat/model';
import { type Screen } from './panel-model';
import { type Viewing } from '../../../domain/assets/model';
import type { TextMessage } from '@tabtalk/i18n';

export type PanelActions = {
  saveInvitePassword: (password: string | null) => Promise<void>;
  updateDraft: (patch: Partial<Draft>, teamId?: string) => void;
  flushDraft: (teamId?: string) => Promise<number>;
  resolveDraftConflict: (keepLocal: boolean) => Promise<void>;
  run: <N extends CommandName>(...args: CommandArgs<N>) => Promise<CommandResult<N> | undefined>;
  guarded: <N extends CommandName>(name: N, payload: CommandPayload<N>, again: () => unknown) => Promise<CommandResult<N> | undefined>;
  /** Page interaction for one site: on or off there, and its danmaku and signal. Chrome is asked by the caller, in the click. */
  setSite: (host: string, patch: Partial<SiteInteraction>) => Promise<void>;
  setFavorites: (update: (old: Favorites) => Favorites) => Promise<void>;
  /** Share viewing's key, kept until pressed again. */
  toggle: (feature: 'share', on: boolean) => Promise<void>;
  removeSite: (host: string | "all") => void;
  siteName: (host: string) => string;
  openSite: (host: string) => void;
  refreshLobby: () => Promise<void>;
  go: (to: Screen) => void;
  back: () => void;
  openNotification: () => void;
  openInvitation: () => void;
  chooseTeam: (id: string) => void;
  mention: (id: string) => void;
  selectAsset: (id: string, view?: Viewing) => void;
  attach: (attachment: Attachment, teamId?: string) => void;
  send: (prepare?: (message: Message) => void) => Promise<boolean>;
  retry: (message: Message) => void;
  /** Bring over: the page in front, as a card, to everyone or to one teammate. */
  call: (url: string, accountId?: string) => Promise<boolean>;
  edit: (message: Message) => void;
  saveEdit: () => void;
  recall: (message: Message) => void;
  createTeam: (name: string, description?: string, avatar?: string) => Promise<void>;
  /** Resolves true once saved. */
  setRecruitment: (active: boolean) => Promise<boolean>;
  requestTeam: (id: string, text: string) => void;
  cancelApplication: (id: string) => void;
  leave: () => void;
  /** After this account leaves or dissolves a team: open the next joined team, else the home, and say what ended. */
  exitTeam: (teamId: string, notice: TextMessage) => void;
  /** Reopens a read-only team from Left squads and keeps it open. */
  openFormerTeam: (id: string) => void;
  /** Delete from this device: hides a read-only team and its history on this device. */
  forgetTeam: (id: string) => void;
  approve: (id: string, accept: boolean) => void;
  startCreate: () => Promise<void>;
  previewInvite: (url: string) => Promise<CommandResult<'invite-preview'> | undefined>;
  copy: (value: string) => Promise<boolean>;
  createAccount: () => Promise<void>;
  /** Resolves with the account's devices when every slot is taken, so the sign-in page can offer to free one. */
  restoreAccount: (words: string[]) => Promise<CommandResult<'account-login'>>;
  importAccount: (words: string[]) => Promise<void>;
  /** Removes a device with the typed phrase from the sign-in page, then signs in again. */
  removeLoginDevice: (words: string[], id: string) => Promise<CommandResult<'account-login'>>;
  setPassword: (password: string) => Promise<void>;
  /** Cancel while signup is still preparing: back to the PIN step with the same phrase. */
  cancelSignup: () => void;
};
