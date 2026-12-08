import { createContext, useContext } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

export const MapPanelFontScale = createContext<number | undefined>(undefined);

export function MapPanelText({ style, ...props }: TextProps) {
  const fontScale = useContext(MapPanelFontScale);
  if (fontScale === undefined) return <Text {...props} style={style} />;

  const { fontSize = 14, lineHeight } = StyleSheet.flatten(style) ?? {};
  return (
    <Text
      {...props}
      allowFontScaling={false}
      style={[
        style,
        {
          fontSize: fontSize * fontScale,
          lineHeight: lineHeight === undefined ? undefined : lineHeight * fontScale,
        },
      ]}
    />
  );
}
