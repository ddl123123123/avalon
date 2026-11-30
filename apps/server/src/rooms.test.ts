import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_SPECTATORS, type Avalon, type RoomSnapshot, type ServerMessage } from '@tabletop/shared';
import { RoomManager, type Connection } from './rooms';

interface Client extends Connection {
  inbox: ServerMessage[];
  /** 最近一次收到的房间快照 */
  room(): RoomSnapshot;
  /** 最近一条指定类型的消息里的文字 */
  last(type: 'error' | 'notice' | 'left'): string | null | undefined;
}

function connect(rooms: RoomManager, id: string): Client {
  const inbox: ServerMessage[] = [];
  const client: Client = {
    identity: null,
    account: null,
    inbox,
    send: (message) => inbox.push(message),
    room() {
      const message = [...inbox].reverse().find((m) => m.type === 'room');
      assert.ok(message?.type === 'room', `${id} 还没有收到房间快照`);
      return message.room;
    },
    last(type) {
      const message = [...inbox].reverse().find((m) => m.type === type);
      if (!message) return undefined;
      return message.type === 'left' ? message.reason : message.type === 'error' || message.type === 'notice' ? message.message : undefined;
    },
  };
  rooms.handle(client, { type: 'hello', clientId: `${id}-browser-client-id` });
  return client;
}

/** 开一间五人阿瓦隆：房主加上 bots 个机器人 */
function avalonRoom(rooms: RoomManager, bots: number) {
  const host = connect(rooms, 'host');
  rooms.handle(host, { type: 'create_room', name: '房主', gameId: 'avalon' });
  for (let i = 0; i < bots; i++) rooms.handle(host, { type: 'add_bot' });
  return { host, code: host.room().code };
}

test('观战席：点观战直接入席，满座时自动改坐观战席', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 3);

  const watcher = connect(rooms, 'watcher');
  rooms.handle(watcher, { type: 'join_room', code, name: '看客', spectate: true });
  assert.deepEqual(watcher.room().spectators.map((s) => s.name), ['看客']);
  assert.equal(watcher.room().players.length, 4, '主动观战不占座位');
  assert.equal(watcher.last('notice'), undefined, '自己点的观战不用再提示');
  assert.deepEqual(host.room().spectators.map((s) => s.name), ['看客'], '同桌也看得到观战席');

  const fifth = connect(rooms, 'fifth');
  rooms.handle(fifth, { type: 'join_room', code, name: '第五人' });
  assert.equal(fifth.room().players.length, 5, '还有空位时照常入座');

  const late = connect(rooms, 'late');
  rooms.handle(late, { type: 'join_room', code, name: '来晚了' });
  assert.deepEqual(late.room().spectators.map((s) => s.name), ['看客', '来晚了']);
  assert.match(late.last('notice') ?? '', /座位满了/);
});

test('观战席：最多五人，再来的人进不了房间', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 4);
  for (let i = 0; i < MAX_SPECTATORS; i++) {
    rooms.handle(connect(rooms, `watcher-${i}`), { type: 'join_room', code, name: `看客${i}`, spectate: true });
  }
  assert.equal(host.room().spectators.length, MAX_SPECTATORS);

  const extra = connect(rooms, 'extra');
  rooms.handle(extra, { type: 'join_room', code, name: '第六位', spectate: true });
  assert.match(extra.last('error') ?? '', /观战席已满/);
  rooms.handle(extra, { type: 'join_room', code, name: '第六位' });
  assert.match(extra.last('error') ?? '', /都坐满了/);
  assert.equal(host.room().spectators.length, MAX_SPECTATORS);
});

test('观战席：对局中可以进来看，只拿公开视角，也不能替人行动', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 4);
  const early = connect(rooms, 'early');
  rooms.handle(early, { type: 'join_room', code, name: '早到', spectate: true });
  rooms.handle(host, { type: 'start_game' });

  const late = connect(rooms, 'late');
  rooms.handle(late, { type: 'join_room', code, name: '晚到' });
  assert.match(late.last('notice') ?? '', /对局已经开始/);

  for (const watcher of [early, late]) {
    const view = watcher.room().view as Avalon.AvalonView;
    assert.equal(view.me, null, '观战视角里没有任何人的身份');
    assert.equal(watcher.room().status, 'playing');
  }
  assert.notEqual((host.room().view as Avalon.AvalonView).me, null);

  rooms.handle(late, { type: 'game_action', action: { type: 'confirm_role' } });
  assert.match(late.last('error') ?? '', /观战中不能操作/);
  rooms.handle(late, { type: 'choose_seat', seatIndex: 0 });
  assert.match(late.last('error') ?? '', /对局进行中/);

  // 房主随时可以把观战的人请走，座位上的人对局中请不走
  rooms.handle(host, { type: 'kick', playerId: late.room().you });
  assert.equal(late.last('left'), '你被房主请出了房间');
  assert.deepEqual(host.room().spectators.map((s) => s.name), ['早到']);
  rooms.handle(host, { type: 'kick', playerId: host.room().players.find((p) => p.isBot)!.id });
  assert.match(host.last('error') ?? '', /对局进行中/);

  // 观战的人离开就是让出位置，不像座位那样保留
  rooms.handle(early, { type: 'leave_room' });
  assert.equal(host.room().spectators.length, 0);
});

test('观战席：大厅里座位和观战席可以互换', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 2);
  const guest = connect(rooms, 'guest');
  rooms.handle(guest, { type: 'join_room', code, name: '客人' });
  assert.equal(guest.room().players.length, 4);

  rooms.handle(guest, { type: 'spectate' });
  assert.equal(guest.room().players.length, 3);
  assert.deepEqual(guest.room().spectators.map((s) => s.id), [guest.room().you]);

  rooms.handle(guest, { type: 'choose_seat', seatIndex: 4 });
  assert.equal(guest.room().spectators.length, 0);
  assert.equal(guest.room().players.find((p) => p.id === guest.room().you)?.seatIndex, 4);

  // 房主也能把人请到观战席；机器人不行
  rooms.handle(host, { type: 'spectate', playerId: guest.room().you });
  assert.deepEqual(host.room().spectators.map((s) => s.name), ['客人']);
  assert.match(guest.last('notice') ?? '', /请到了观战席/);
  rooms.handle(host, { type: 'spectate', playerId: host.room().players.find((p) => p.isBot)!.id });
  assert.match(host.last('error') ?? '', /机器人/);

  // 观战席上的人没有房主以外的权限
  rooms.handle(guest, { type: 'add_bot' });
  assert.match(guest.last('error') ?? '', /观战中不能操作/);
});

test('观战席：房主去观战时交出房主，没人能接手就不让走', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 2);
  rooms.handle(host, { type: 'spectate' });
  assert.match(host.last('error') ?? '', /接手房主/);
  assert.equal(host.room().spectators.length, 0);

  const guest = connect(rooms, 'guest');
  rooms.handle(guest, { type: 'join_room', code, name: '客人' });
  rooms.handle(host, { type: 'spectate' });
  assert.equal(host.room().hostId, guest.room().you);
  assert.deepEqual(host.room().spectators.map((s) => s.name), ['房主']);

  // 座位上的真人都走了、只剩观战的人：房主空着，谁先入座谁接手
  rooms.handle(guest, { type: 'leave_room' });
  assert.equal(host.room().hostId, '');
  rooms.handle(host, { type: 'choose_seat', seatIndex: 0 });
  assert.equal(host.room().hostId, host.room().you);
});

test('房主暂时掉线时，新来的人不会顶掉房主', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 0);
  const hostId = host.room().you;
  rooms.disconnect(host);

  const guest = connect(rooms, 'guest');
  rooms.handle(guest, { type: 'join_room', code, name: '客人' });
  assert.equal(guest.room().hostId, hostId);

  // 房主回来（同一个浏览器重连）还是房主，掉线计时也随之取消
  const back = connect(rooms, 'host');
  rooms.handle(back, { type: 'join_room', code, name: '房主' });
  assert.equal(back.room().hostId, back.room().you);
  assert.equal(back.room().players.every((p) => p.connected), true);
});

test('观战席：刷新重连后还在观战席，名字照常更新', () => {
  const rooms = new RoomManager();
  const { host, code } = avalonRoom(rooms, 4);
  const first = connect(rooms, 'watcher');
  rooms.handle(first, { type: 'join_room', code, name: '看客', spectate: true });
  rooms.handle(host, { type: 'start_game' });

  // 同一个浏览器重新连上来（clientId 相同），不带 spectate 也回到观战席
  const second = connect(rooms, 'watcher');
  rooms.handle(second, { type: 'join_room', code, name: '换了名字' });
  assert.equal(first.last('left'), '你在另一个窗口或设备上打开了这个房间');
  assert.deepEqual(second.room().spectators, [{ id: second.room().you, name: '换了名字', connected: true }]);
  assert.equal(second.room().players.length, 5);
});
