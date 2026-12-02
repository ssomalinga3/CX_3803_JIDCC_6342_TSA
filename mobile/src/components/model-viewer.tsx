import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import type { FeatureModel } from '@/data/feature-models';
import {
  modelChunkScripts,
  modelDocument,
  parseModelViewerMessage,
} from '@/data/model-viewer-html';
import { useTheme } from '@/hooks/use-theme';

const LOAD_TIMEOUT_MS = 20_000;
const ORIGIN = 'https://model.cascade.invalid';

type Status = 'loading' | 'ready' | 'error';

/**
 * Interactive baked 3D model: drag to orbit, pinch to zoom. The poster still
 * shows until the WebGL view has drawn its first frame, and stays as the
 * fallback if WebGL or the model fails. Everything is bundled and offline.
 */
export function ModelViewer({
  model,
  onDraggingChange,
}: {
  model: FeatureModel;
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const theme = useTheme();
  const webview = useRef<WebView>(null);
  const [attempt, setAttempt] = useState(0);
  const [session] = useState(() => Math.random().toString(36).slice(2));
  const [html, setHtml] = useState<string>();
  // Base64 GLBs, injected once the page reports 'ready' (not inlined in the HTML).
  const assets = useRef<{ model: string; water?: string }>(undefined);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    let cancelled = false;
    const read = async (module: number) => {
      const asset = await Asset.fromModule(module).downloadAsync();
      if (!asset.localUri) throw new Error('Model asset unavailable');
      return new File(asset.localUri).base64();
    };
    (async () => {
      const [glb, water] = await Promise.all([
        read(model.glb),
        model.water ? read(model.water.glb) : undefined,
      ]);
      if (cancelled) return;
      assets.current = { model: glb, water };
      setHtml(
        modelDocument({
          session,
          viewDirection: model.viewDirection,
          environment: model.environment,
          framing: model.posterFraming,
          water:
            model.water && water
              ? { duration: model.water.duration, startTime: model.water.startTime }
              : undefined,
        }),
      );
    })().catch(() => {
      if (!cancelled) setStatus('error');
    });
    return () => {
      cancelled = true;
    };
  }, [model, session, attempt]);

  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => setStatus('error'), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status, attempt]);

  const retry = () => {
    setHtml(undefined);
    setStatus('loading');
    setAttempt((n) => n + 1);
  };
  const rotate = (degrees: number) =>
    webview.current?.injectJavaScript(`window.rotateModel&&window.rotateModel(${degrees});true;`);

  return (
    <View style={styles.container}>
      <View
        testID="model-viewer"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={model.label}
        accessibilityHint="Drag to orbit and pinch to zoom. Swipe up or down to rotate it."
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          rotate(nativeEvent.actionName === 'increment' ? 30 : -30)
        }
        // Stop the sheet scrolling as soon as a finger lands on the model.
        onTouchStart={() => onDraggingChange?.(true)}
        onTouchEnd={() => onDraggingChange?.(false)}
        onTouchCancel={() => onDraggingChange?.(false)}
        style={[styles.stage, { aspectRatio: model.posterAspectRatio }]}
      >
        {html && status !== 'error' ? (
          <WebView
            key={attempt}
            ref={webview}
            testID="model-viewer-webview"
            source={{ html, baseUrl: ORIGIN }}
            originWhitelist={['about:*', ORIGIN]}
            // Inline HTML loads as about:blank then the base URL; nothing else may load.
            onShouldStartLoadWithRequest={(request) =>
              request.url === 'about:blank' || request.url === `${ORIGIN}/`
            }
            javaScriptEnabled
            domStorageEnabled={false}
            geolocationEnabled={false}
            cacheEnabled={false}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            javaScriptCanOpenWindowsAutomatically={false}
            setSupportMultipleWindows={false}
            thirdPartyCookiesEnabled={false}
            sharedCookiesEnabled={false}
            mixedContentMode="never"
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            androidLayerType="hardware"
            // Stays visible under the poster: a hidden WebView may not draw or run frames.
            style={styles.webview}
            onMessage={(event) => {
              const message = parseModelViewerMessage(event.nativeEvent.data, session);
              if (message?.type === 'ready' && assets.current) {
                const { model: glb, water } = assets.current;
                for (const script of [
                  ...modelChunkScripts('model', glb),
                  ...(water ? modelChunkScripts('water', water) : []),
                ])
                  webview.current?.injectJavaScript(script);
              } else if (message?.type === 'loaded') setStatus('ready');
              else if (message?.type === 'error') setStatus('error');
              else if (message?.type === 'drag') onDraggingChange?.(message.active);
            }}
            onError={() => setStatus('error')}
            onContentProcessDidTerminate={() => setStatus('error')}
            onRenderProcessGone={() => setStatus('error')}
          />
        ) : null}
        {status !== 'ready' ? (
          <Image
            testID="model-viewer-poster"
            source={model.poster}
            contentFit="contain"
            transition={0}
            style={StyleSheet.absoluteFill}
            accessible={false}
          />
        ) : null}
        {status === 'loading' ? (
          <Text style={[styles.loading, { color: theme.textSecondary }]}>Loading 3D model…</Text>
        ) : null}
      </View>
      {status === 'error' ? (
        <View style={styles.row}>
          <Text style={[styles.hint, { color: theme.textSecondary }]}>3D view unavailable</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry 3D view"
            onPress={retry}
            style={styles.retry}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  stage: { width: '100%', overflow: 'hidden' },
  // In the poster's empty margin above the model, so it doesn't cover it.
  loading: { position: 'absolute', top: 4, left: 0, right: 0, fontSize: 13, textAlign: 'center' },
  webview: { flex: 1, backgroundColor: 'transparent' },
  hint: { fontSize: 13, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  retry: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: '#007aff', fontSize: 15, fontWeight: '600' },
});
