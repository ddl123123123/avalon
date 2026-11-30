import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { MAX_SPECTATORS, type RoomSnapshot } from '@tabletop/shared';
import { net } from '../net/client';
import { EyeIcon, ExitIcon, ManageMenu } from './ManageMenu';
import { ResponsiveSheet } from './ResponsiveSheet';

/** 我是不是坐在观战席上（看得到公开牌面，不能行动） */
export function isSpectating(room: RoomSnapshot): boolean {
  return room.spectators?.some((spectator) => spectator.id === room.you) ?? false;
}

/**
 * 大厅里圆桌下面的观战席：一排名牌。
 * 入座的人可以从这里退到观战席；房主点名牌可以把人请出房间。
 */
export function SpectatorBench({ room }: { room: RoomSnapshot }) {
  const spectators = room.spectators ?? [];
  const watching = isSpectating(room);
  const isHost = room.hostId === room.you;
  const full = spectators.length >= MAX_SPECTATORS;
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const openId = spectators.some((spectator) => spectator.id === menuFor) ? menuFor : null;

  return (
    <section className="bench" aria-label={`观战席，${spectators.length} / ${MAX_SPECTATORS} 人`}>
      <header className="bench-head">
        <h2><EyeIcon />观战席</h2>
        <span className="bench-count"><b>{spectators.length}</b> / {MAX_SPECTATORS}</span>
      </header>
      {spectators.length > 0 ? (
        <ul className="bench-list">
          {spectators.map((spectator, index) => {
            const mine = spectator.id === room.you;
            const face = (
              <>
                <i className="bench-dot" aria-hidden="true" />
                <span className="bench-name">{spectator.name}</span>
                {mine && <span className="seat-you">你</span>}
                {!spectator.connected && <small>掉线了</small>}
              </>
            );
            const tone = `${spectator.connected ? '' : ' is-offline'}${mine ? ' is-me' : ''}`;
            if (!isHost) return <li key={spectator.id} className={`bench-chip${tone}`}>{face}</li>;
            const open = openId === spectator.id;
            return (
              <li key={spectator.id} className="manage-anchor">
                <button type="button" className={`bench-chip bench-chip-button${tone}`} aria-haspopup="menu" aria-expanded={open}
                  aria-label={`管理观战的 ${spectator.name}`} onClick={() => setMenuFor(open ? null : spectator.id)}>
                  {face}
                  <span className="bench-caret" aria-hidden="true" />
                </button>
                <AnimatePresence>
                  {open && (
                    <ManageMenu
                      label={`管理 ${spectator.name}`}
                      heading={spectator.name}
                      tag={spectator.connected ? '观战中' : '掉线了'}
                      side="above"
                      // 前两张名牌贴着左边，菜单往右展开；后面的往左收，免得伸出屏幕
                      align={index < 2 ? 'start' : 'end'}
                      actions={[{ label: '请出房间', icon: <ExitIcon />, tone: 'danger', onSelect: () => net.kick(spectator.id) }]}
                      onClose={() => setMenuFor(null)}
                    />
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="bench-empty">还没有人观战。座位满了或开局后才到的朋友，会先坐在这里。</p>
      )}
      {!watching && (
        <button type="button" className="btn btn-ghost btn-small bench-action" disabled={full} onClick={() => net.spectate()}>
          {full ? '观战席已满' : '去观战席'}
        </button>
      )}
    </section>
  );
}

/**
 * 对局顶栏里的观战标记：有人观战（或自己在观战）时才出现，点开看观战席上都有谁。
 */
export function SpectatorChip({ room }: { room: RoomSnapshot }) {
  const spectators = room.spectators ?? [];
  const watching = isSpectating(room);
  const isHost = room.hostId === room.you;
  const [open, setOpen] = useState(false);
  if (!spectators.length) return null;

  return (
    <>
      <button type="button" className={`watch-chip${watching ? ' is-me' : ''}`} aria-haspopup="dialog"
        aria-label={`${watching ? '你在观战。' : ''}观战席 ${spectators.length} 人，点开查看`} onClick={() => setOpen(true)}>
        <EyeIcon />
        {watching && <em>观战中</em>}
        <b>{spectators.length}</b>
      </button>
      <AnimatePresence>
        {open && (
          <ResponsiveSheet key="spectators" label="观战席" onClose={() => setOpen(false)} className="bench-sheet">
            <header className="drawer-head">
              <h2>观战席 <small>{spectators.length} / {MAX_SPECTATORS}</small></h2>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>关闭</button>
            </header>
            <p className="bench-sheet-note">
              {watching
                ? '你在观战席，只看得到桌面上公开的信息。这一局结束、回到大厅后可以入座。'
                : '观战的人只看得到桌面上公开的信息，看不到任何人的暗牌和身份。'}
            </p>
            <ul className="bench-rows">
              {spectators.map((spectator) => (
                <li key={spectator.id} className={spectator.connected ? '' : 'is-offline'}>
                  <i className="bench-dot" aria-hidden="true" />
                  <span className="bench-name">{spectator.name}</span>
                  {spectator.id === room.you && <span className="seat-you">你</span>}
                  {!spectator.connected && <small>掉线了</small>}
                  {isHost && (
                    <button type="button" className="btn btn-ghost btn-small bench-row-remove" onClick={() => net.kick(spectator.id)}>
                      请出房间
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </ResponsiveSheet>
        )}
      </AnimatePresence>
    </>
  );
}

/** 对局顶栏的左半边：离开按钮，旁边跟着观战标记 */
export function RoomLead({ room, leaveLabel = '离开' }: { room: RoomSnapshot; leaveLabel?: string }) {
  return (
    <div className="room-bar-lead">
      <button type="button" className="link" onClick={net.leaveRoom}>{leaveLabel}</button>
      <SpectatorChip room={room} />
    </div>
  );
}
