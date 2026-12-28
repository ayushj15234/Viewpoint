import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors } from './HikeScreens';

export function ProfilePhoto({ uri, size = 64, label = 'Your profile photo' }: { uri?: string; size?: number; label?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  return <View style={[s.photo, { width: size, height: size, borderRadius: size / 2 }]}>
    {uri && !failed ? <Image source={{ uri }} style={StyleSheet.absoluteFill} accessibilityLabel={label} onError={() => setFailed(true)} /> : <Feather name="user" size={size * 0.47} color={colors.green} />}
  </View>;
}

const s = StyleSheet.create({ photo: { backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } });
