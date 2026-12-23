import { StyleProp, TextInput, TextStyle } from 'react-native';
import { colors } from './HikeScreens';

export type DateFieldProps = { label: string; value: string; onChange: (value: string) => void; style: StyleProp<TextStyle> };

// Phones type the date. Browsers use DateField.web.tsx, which has a calendar.
export function DateField({ label, value, onChange, style }: DateFieldProps) {
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" maxLength={10} style={style} />;
}
