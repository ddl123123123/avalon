import type { PlayerId } from './framework';

/** 房间与联机协议：与具体桌游无关。 */

export type RoomStatus = 'lobby' | 'playing' | 'ended';

export interface RoomPlayer {
  id: PlayerId;
  name: string;
  connected: boolean;
  isBot: boolean;
  /** 从 0 开始的固定座位号；大厅中的空座不会压缩编号。 */
  seatIndex: number;
}

/** 观战席上的人：看得到公开的牌面，不占座位，也不能行动。 */
export interface RoomSpectator {
  id: PlayerId;
  name: string;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  gameId: string;
  /** 房主的玩家 id；座位上暂时没有真人时为空串。 */
  hostId: PlayerId;
  /** 座位顺序 */
  players: RoomPlayer[];
  /** 观战席，按入席先后排列，最多 MAX_SPECTATORS 人。 */
  spectators: RoomSpectator[];
  status: RoomStatus;
  options: unknown;
  /** 房主指定的开局人数；未使用固定人数的桌游为 null。 */
  targetPlayers: number | null;
  /** 当前人数和选项下不能开局的原因；可以开局时为 null */
  startBlocker: string | null;
  /** 每开一局加一，客户端用它区分不同的对局 */
  gameSeq: number;
  /** 服务器生成房间快照时的时间，用于对齐手动倒计时。 */
  serverTime?: number;
  /** 当前玩家视角下的对局信息；大厅阶段为 null */
  view: unknown | null;
  you: PlayerId;
  /** 阿瓦隆大厅中的服务端模型选项。不会包含密钥、私密身份或实际角色路由。 */
  avalonModels?: {
    profiles: { id: string; label: string }[];
    seats: Record<PlayerId, string | null>;
    defaultForNewBots: string | null;
  };
}

export type AvalonAssistantFeature =
  | 'team-comparison'
  | 'role-coach'
  | 'speech-prep'
  | 'speech-polish'
  | 'speech-summary'
  | 'rules-qa'
  | 'post-game-review';

/** 注册用户的公开资料。登录令牌只放在 HttpOnly Cookie 里，前端拿不到。 */
export interface AccountUser {
  id: string;
  /** 登录用的用户名（不区分大小写） */
  username: string;
  /** 入座时同桌看到的名字 */
  displayName: string;
  /** 能打开管理页（/admin）。只能在服务器上用命令行授予 */
  isAdmin?: boolean;
}

/** 当前身份在服务器上占着座位的房间：换设备登录后用它找回对局 */
export interface SeatSummary {
  code: string;
  gameId: string;
  status: RoomStatus;
}

export type ClientMessage =
  /**
   * clientId 是浏览器保存的游客标识。带着登录 Cookie 连上来时，服务器改用账号认人；
   * guest 为 true 时忽略 Cookie（调试用的 ?as= 标签页）。
   */
  | { type: 'hello'; clientId: string; guest?: boolean }
  | { type: 'create_room'; name: string; gameId: string; options?: unknown }
  /**
   * spectate 为 true 时直接进观战席。不带时优先入座；
   * 座位满了或对局已经开始，就改坐观战席。
   */
  | { type: 'join_room'; code: string; name: string; spectate?: boolean }
  | { type: 'leave_room' }
  /** 大厅里换座位；观战席上的人用它入座。 */
  | { type: 'choose_seat'; seatIndex: number }
  /** 大厅里从座位退到观战席。带 playerId 时是房主把那位玩家请到观战席。 */
  | { type: 'spectate'; playerId?: PlayerId }
  /** options 是增量：只包含要修改的那几项 */
  | { type: 'set_options'; options: unknown }
  | { type: 'set_player_count'; playerCount: number }
  | { type: 'add_bot' }
  | { type: 'set_avalon_bot_model'; playerId: PlayerId; profile: string | null }
  | { type: 'set_avalon_bot_models'; profile: string | null }
  /** 房主请人离开：座位上的人只能在大厅里请走，观战席上的人随时可以。 */
  | { type: 'kick'; playerId: PlayerId }
  | { type: 'start_game' }
  | { type: 'game_action'; action: unknown }
  | {
      type: 'avalon_assistant';
      requestId: string;
      feature: AvalonAssistantFeature;
      question?: string;
      privateNotes?: string;
      speech?: { round: number; text: string };
      draft?: { gameSeq: number; turn: string; text: string };
    }
  | { type: 'back_to_lobby' };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: PlayerId;
      roomCode: string | null;
      /** 这条连接认出的账号；游客为 null */
      account: AccountUser | null;
      /** 这个身份还占着座位的房间（进行中的对局可以凭它回去） */
      seats: SeatSummary[];
    }
  | { type: 'room'; room: RoomSnapshot }
  | { type: 'avalon_assistant_result'; requestId: string; content: string; privateAnalysis?: string }
  | { type: 'avalon_assistant_error'; requestId: string; message: string }
  | { type: 'left'; reason: string | null }
  /** 不是出错，只是要告诉这位玩家一声（比如被安排到了观战席） */
  | { type: 'notice'; message: string }
  | { type: 'error'; message: string };

export const NAME_MAX_LENGTH = 12;
/** 每个房间观战席的人数上限 */
export const MAX_SPECTATORS = 5;
export const GAME_MESSAGE_BYTES = 64 * 1024;
