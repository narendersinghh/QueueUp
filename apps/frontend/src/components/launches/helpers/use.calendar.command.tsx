'use client';

import EventEmitter from 'events';
import { useEffect, useRef } from 'react';
import type { ListStateFilter } from '@gitroom/frontend/components/launches/calendar.context';

// Commands for the calendar page sent from outside of it (the command
// palette). A command sent while the calendar is not on screen yet (the
// palette navigated to it) waits a little for the calendar to listen.
export interface CalendarCommands {
  'create-post': { integration?: string };
  'add-channel': {};
  today: {};
  customer: { customer: string };
  status: { state: ListStateFilter; list?: boolean };
}
type CalendarCommand = keyof CalendarCommands;

const emitter = new EventEmitter();
const pending: { [K in CalendarCommand]?: { payload: CalendarCommands[K]; at: number } } = {};
const PENDING_TIMEOUT = 20000;

export const sendCalendarCommand = <K extends CalendarCommand>(
  name: K,
  payload: CalendarCommands[K]
) => {
  if (emitter.listenerCount(name)) {
    emitter.emit(name, payload);
    return;
  }
  pending[name] = { payload, at: Date.now() } as any;
};

export const useCalendarCommandListener = <K extends CalendarCommand>(
  name: K,
  callback: (payload: CalendarCommands[K]) => void
) => {
  // the latest callback, without listening again on every render
  const ref = useRef(callback);
  ref.current = callback;
  useEffect(() => {
    const run = (payload: CalendarCommands[K]) => ref.current(payload);
    emitter.on(name, run);
    const waiting = pending[name];
    delete pending[name];
    if (waiting && Date.now() - waiting.at < PENDING_TIMEOUT) {
      run(waiting.payload as CalendarCommands[K]);
    }
    return () => {
      emitter.off(name, run);
    };
  }, [name]);
};
