import { StyleSheet } from 'react-native';
import type { DateFieldProps } from './DateField';
import { today } from './hikes';

// The browser's own date input. It keeps its own text, because a half-typed date has no value to pass back.
// Clearing part of a date fires no input event, so key presses and leaving the field are checked too.
export function DateField({ label, value, onChange, style }: DateFieldProps) {
  const report = ({ currentTarget: input }: { currentTarget: HTMLInputElement }) => onChange(input.validity.badInput ? 'incomplete' : input.value);
  return <input type="date" aria-label={label} defaultValue={value} max={today()} onInput={report} onKeyUp={report} onBlur={report} style={StyleSheet.flatten([s.input, style]) as React.CSSProperties} />;
}

const s = StyleSheet.create({ input: { boxSizing: 'border-box', width: '100%', fontFamily: 'system-ui, sans-serif', borderStyle: 'solid' } as object });
