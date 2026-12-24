import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC, ReactNode, useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import clsx from 'clsx';
import { Calendar, TimeInput } from '@mantine/dates';
import { useClickOutside } from '@mantine/hooks';
import { Button } from '@gitroom/react/form/button';
import { isUSCitizen } from './isuscitizen.utils';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  getTimezone,
  newDayjs,
  toPickerDate,
} from '@gitroom/frontend/components/layout/set.timezone';
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DropdownArrowIcon,
} from '@gitroom/frontend/components/ui/icons';

// the city of a timezone, some browsers still give the former name of it
const CITIES: Record<string, string> = {
  Calcutta: 'Kolkata',
  Saigon: 'Ho Chi Minh City',
  Katmandu: 'Kathmandu',
  Rangoon: 'Yangon',
  Kiev: 'Kyiv',
};

// which timezone the times are in, like "Time zone: Kolkata (GMT+5:30)"
export const TimezoneLine: FC<{ date?: dayjs.Dayjs; className?: string }> = ({
  date,
  className,
}) => {
  const t = useT();
  const city = getTimezone().split('/').pop()!.replace(/_/g, ' ');
  const offset = (date || newDayjs()).utcOffset();
  const minutes = Math.abs(offset) % 60;
  return (
    <div className={clsx('text-[12px] leading-[16px] text-textItemBlur', className)}>
      {t('time_zone_is', 'Time zone: {{city}} ({{offset}})', {
        city: CITIES[city] || city,
        offset: `GMT${offset < 0 ? '-' : '+'}${Math.floor(
          Math.abs(offset) / 60
        )}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`,
        interpolation: { escapeValue: false },
      })}{' '}
      {/* a new tab: the editor stays open with what was written */}
      <a
        href="/settings?tab=global_settings"
        target="_blank"
        rel="noreferrer"
        aria-label={t('change_time_zone', 'Change time zone')}
        className="underline hover:text-newTextColor"
      >
        {t('change', 'Change')}
      </a>
    </div>
  );
};

// one part of the time in the mobile sheet, typed or stepped with the arrows
const TimeField: FC<{
  value: number;
  min: number;
  max: number;
  pad?: boolean;
  onChange: (value: number) => void;
}> = ({ value, min, max, pad, onChange }) => {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const format = (num: number) =>
    pad ? String(num).padStart(2, '0') : String(num);
  const step = (delta: number) => () => {
    const range = max - min + 1;
    onChange(((value - min + delta + range) % range) + min);
  };

  return (
    <div className="w-[74px] min-w-[56px] flex flex-col items-center gap-[4px] text-textItemBlur">
      <div {...clickable(step(1), t('later', 'Later'))} className="cursor-pointer">
        <DropdownArrowIcon rotated={true} />
      </div>
      <input
        value={text ?? format(value)}
        placeholder={format(value)}
        inputMode="numeric"
        maxLength={2}
        onFocus={() => setText('')}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={() => {
          const num = parseInt(text || '', 10);
          if (!isNaN(num)) {
            onChange(Math.min(max, Math.max(min, num)));
          }
          setText(null);
        }}
        className="w-full h-[52px] rounded-[10px] border border-btnBorder focus:border-btnPrimary bg-newBgColorInner text-center text-[14px] text-textColor outline-none"
      />
      <div {...clickable(step(-1), t('earlier', 'Earlier'))} className="cursor-pointer">
        <DropdownArrowIcon />
      </div>
    </div>
  );
};

// the calendar and the time, in the desktop popover or in the mobile sheet
export const DatePickerPanel: FC<{
  date: dayjs.Dayjs;
  onChange: (day: dayjs.Dayjs) => void;
  sheet?: boolean;
}> = (props) => {
  const { date, onChange, sheet } = props;
  const t = useT();
  const [month, setMonth] = useState(toPickerDate(date));

  // the pickers give machine-local dates, so their wall clock is read with
  // plain dayjs and then placed in the user's timezone
  const changeDate = useCallback(
    (type: 'date' | 'time') => (day: Date) => {
      onChange(
        newDayjs(
          type === 'time'
            ? date.format('YYYY-MM-DD') + ' ' + dayjs(day).format('HH:mm:ss')
            : dayjs(day).format('YYYY-MM-DD') + ' ' + date.format('HH:mm:ss')
        )
      );
    },
    [date, onChange]
  );

  const changeTime = useCallback(
    (hour: number, minute: number) => {
      onChange(
        newDayjs(
          date.format('YYYY-MM-DD') +
            ' ' +
            [hour, minute, 0].map((p) => String(p).padStart(2, '0')).join(':')
        )
      );
    },
    [date, onChange]
  );

  if (sheet) {
    const twelveHours = isUSCitizen();
    const pm = date.hour() >= 12;
    return (
      <div className="flex flex-col">
        <div className="flex items-center gap-[16px] mb-[12px]">
          <div className="w-[55px] text-[15px] font-[600]">
            {t('date', 'Date')}
          </div>
          <div className="flex-1 h-[52px] px-[16px] flex items-center rounded-[10px] border border-btnBorder bg-newBgColorInner text-[14px]">
            {date.format('ddd, D MMMM')}
          </div>
        </div>
        <div className="bg-newSettings rounded-[12px] px-[16px] py-[12px] mb-[24px]">
          <div className="flex items-center gap-[8px] mb-[12px]">
            <div className="flex-1 text-[15px] font-[600]">
              {dayjs(month).format('MMMM, YYYY')}
            </div>
            <div
              {...clickable(
                () => setMonth(dayjs(month).subtract(1, 'month').toDate()),
                t('previous_month', 'Previous month')
              )}
              className="w-[32px] h-[32px] flex justify-center items-center cursor-pointer text-textItemBlur"
            >
              <ChevronLeftIcon
                size={20}
                strokeWidth={1.8}
                className="rtl:rotate-180"
              />
            </div>
            <div
              {...clickable(
                () => setMonth(dayjs(month).add(1, 'month').toDate()),
                t('next_month', 'Next month')
              )}
              className="w-[32px] h-[32px] flex justify-center items-center cursor-pointer text-textItemBlur"
            >
              <ChevronRightIcon
                size={20}
                strokeWidth={1.8}
                className="rtl:rotate-180"
              />
            </div>
          </div>
          <Calendar
            fullWidth={true}
            locale={dayjs.locale()}
            month={month}
            onMonthChange={setMonth}
            onChange={(day) => {
              setMonth(day);
              changeDate('date')(day);
            }}
            value={toPickerDate(date)}
            dayClassName={(day, modifiers) =>
              clsx(
                '!w-full !max-w-[40px] !h-[40px] !leading-[40px] !rounded-[8px] !text-[14px]',
                modifiers.selected
                  ? '!bg-boxFocused !text-textItemFocused !font-[600] !outline-none'
                  : modifiers.outside ||
                    dayjs(day).isBefore(toPickerDate(newDayjs()), 'day')
                  ? '!text-newTextColor/30 !font-[400]'
                  : dayjs(day).isSame(toPickerDate(newDayjs()), 'day')
                  ? '!text-newTableTextFocused !font-[600]'
                  : '!text-textItemBlur !font-[400]'
              )
            }
            classNames={{
              calendarHeader: '!hidden',
              cell: '!py-[4px] !border-t-0 text-center',
              day: 'hover:bg-boxHover',
              weekday: '!text-[15px] !font-[600] !text-textItemBlur',
              weekdayCell: '!pb-[4px] !h-[39px]',
            }}
          />
        </div>
        <div className="flex items-center gap-[16px]">
          <div className="w-[55px] text-[15px] font-[600]">
            {t('time', 'Time')}
          </div>
          <div className="flex items-center gap-[12px] min-w-0">
            <div className="flex rtl:flex-row-reverse items-center gap-[4px] min-w-0">
              {twelveHours ? (
                <TimeField
                  value={date.hour() % 12 || 12}
                  min={1}
                  max={12}
                  onChange={(hour) =>
                    changeTime((hour % 12) + (pm ? 12 : 0), date.minute())
                  }
                />
              ) : (
                <TimeField
                  value={date.hour()}
                  min={0}
                  max={23}
                  pad={true}
                  onChange={(hour) => changeTime(hour, date.minute())}
                />
              )}
              <div className="text-[14px] font-[600]">:</div>
              <TimeField
                value={date.minute()}
                min={0}
                max={59}
                pad={true}
                onChange={(minute) => changeTime(date.hour(), minute)}
              />
            </div>
            {twelveHours && (
              <div className="h-[52px] flex gap-[3px] p-[4px] rounded-[8px] border border-btnBorder bg-newBgColorInner">
                {[false, true].map((isPm) => (
                  <div
                    key={String(isPm)}
                    {...clickable(() =>
                      changeTime(
                        (date.hour() % 12) + (isPm ? 12 : 0),
                        date.minute()
                      )
                    )}
                    className={clsx(
                      'w-[44px] h-[44px] flex justify-center items-center rounded-[6px] text-[14px] cursor-pointer select-none',
                      isPm === pm
                        ? 'bg-boxFocused text-textItemFocused'
                        : 'text-textItemBlur'
                    )}
                  >
                    {isPm ? 'pm' : 'am'}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <TimezoneLine date={date} className="mt-[16px]" />
      </div>
    );
  }

  return (
    <>
      <Calendar
        initialMonth={month}
        onChange={changeDate('date')}
        value={toPickerDate(date)}
        dayClassName={(day, modifiers) => {
          if (modifiers.selected) {
            return '!text-white !bg-btnPrimary !outline-none !rounded-[8px]';
          }
          // the days that passed are faded too, a post can't go out on them
          if (
            modifiers.outside ||
            dayjs(day).isBefore(toPickerDate(newDayjs()), 'day')
          ) {
            return '!text-newTextColor/30 !rounded-[8px]';
          }
          return '!text-newTextColor !rounded-[8px]';
        }}
        classNames={{
          day: 'hover:bg-boxHover',
          calendarHeaderControl: 'text-newTextColor hover:bg-boxHover !rounded-[8px]',
          calendarHeaderLevel: 'text-newTextColor hover:bg-boxHover !rounded-[8px]',
          weekday: '!text-textItemBlur',
        }}
      />
      <TimeInput
        onChange={changeDate('time')}
        format={isUSCitizen() ? '12' : '24'}
        label={t('time', 'Time')}
        classNames={{
          label: 'text-textColor py-[12px]',
          input:
            'bg-sixth h-[40px] border border-tableBorder text-textColor rounded-[4px] outline-none',
        }}
        defaultValue={toPickerDate(date)}
      />
      <TimezoneLine date={date} className="mt-[8px]" />
    </>
  );
};

export const DatePicker: FC<{
  date: dayjs.Dayjs;
  onChange: (day: dayjs.Dayjs) => void;
  // opens a picker somewhere else instead of the popover
  onOpen?: () => void;
  // over the calendar, like which channels the date is for
  children?: ReactNode;
}> = (props) => {
  const { date, onChange, onOpen, children } = props;
  const [open, setOpen] = useState(false);
  const t = useT();

  const changeShow = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);
  const ref = useClickOutside<HTMLDivElement>(() => {
    setOpen(false);
  });
  // Escape closes the picker, and not the editor around it
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        ref.current?.focus();
      }
    };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, [open]);
  return (
    <div
      className="px-[16px] border border-btnBorder bg-btnSimple rounded-[10px] justify-center flex gap-[8px] items-center relative h-[40px] text-[14px] mobile:text-[13px] whitespace-nowrap font-[600] ml-[7px] mobile:ml-0 select-none flex-1 mobile:min-w-0 cursor-pointer transition-colors hover:bg-btnHover"
      {...clickable(onOpen || changeShow)}
      aria-expanded={open}
      ref={ref}
    >
      <div className="cursor-pointer">
        <CalendarIcon />
      </div>
      <div className="cursor-pointer mobile:hidden">
        {date.format(isUSCitizen() ? 'MM/DD/YYYY hh:mm A' : 'DD/MM/YYYY HH:mm')}
      </div>
      <div className="cursor-pointer hidden mobile:block truncate">
        {date.format(isUSCitizen() ? 'MMM D, h:mm A' : 'D MMM, HH:mm')}
      </div>
      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-fadeIn absolute bottom-[100%] mb-[12px] start-[50%] -translate-x-[50%] bg-newBgColorInner border border-newBorder text-newTextColor rounded-[12px] shadow-menu z-[300] p-[16px] flex flex-col cursor-default"
        >
          {children}
          <DatePickerPanel date={date} onChange={onChange} />
          <Button className="mt-[12px]" onClick={changeShow}>
            {t('done', 'Done')}
          </Button>
        </div>
      )}
    </div>
  );
};
