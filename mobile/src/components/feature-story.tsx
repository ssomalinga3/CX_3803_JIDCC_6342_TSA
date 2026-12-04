import { Image } from 'expo-image';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  READ_MORE_LABEL,
  type FeatureStory,
  type StoryBlock,
  type StoryImage,
} from '@/data/feature-stories';
import { useTheme } from '@/hooks/use-theme';

type Theme = ReturnType<typeof useTheme>;

const LINK_HINT = 'Opens the website in a browser. Needs an internet connection.';

// External pages open only from an explicit tap; nothing is prefetched.
export async function openExternalPage(url: string) {
  try {
    await openBrowserAsync(url, { presentationStyle: WebBrowserPresentationStyle.AUTOMATIC });
  } catch {
    await Linking.openURL(url).catch(() => undefined);
  }
}

function StoryFigure({ image, theme }: { image: StoryImage; theme: Theme }) {
  return (
    <View style={styles.figure}>
      <Image
        testID={`story-image-${image.id}`}
        source={image.source}
        accessible
        accessibilityRole="image"
        accessibilityLabel={image.alt}
        contentFit="cover"
        style={[styles.image, { aspectRatio: image.aspectRatio }]}
      />
      <Text style={[styles.caption, { color: theme.text }]}>{image.caption}</Text>
      <Text style={[styles.credit, { color: theme.textSecondary }]}>{image.credit}</Text>
    </View>
  );
}

function Blocks({ blocks, theme }: { blocks: StoryBlock[]; theme: Theme }) {
  return blocks.map((block, index) =>
    'text' in block ? (
      <Text key={index} style={[styles.body, { color: theme.textSecondary }]}>
        {block.text}
      </Text>
    ) : (
      <StoryFigure key={index} image={block.image} theme={theme} />
    ),
  );
}

function ExternalLinkRow({ label, url, note }: { label: string; url: string; note?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={LINK_HINT}
      onPress={() => openExternalPage(url)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label} ↗</Text>
      {note ? <Text style={[styles.linkNote, { color: theme.textSecondary }]}>{note}</Text> : null}
    </Pressable>
  );
}

/** The story's title card and sections, shown above the map attributes. */
export function FeatureStoryBody({
  story,
  onViewBattlefield,
}: {
  story: FeatureStory;
  onViewBattlefield?: () => void;
}) {
  const theme = useTheme();
  return (
    <>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {story.title}
        </Text>
        {onViewBattlefield ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Shows the historical battlefield areas on the map."
            onPress={onViewBattlefield}
            style={({ pressed }) => [
              styles.battlefieldAction,
              { backgroundColor: theme.background },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.actionText, { color: theme.text }]}>View battlefield</Text>
          </Pressable>
        ) : null}
        <Blocks blocks={story.lead} theme={theme} />
      </View>
      {story.sections.map((section) => (
        <View
          key={section.heading}
          style={[styles.card, { backgroundColor: theme.backgroundElement }]}
        >
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
            {section.heading}
          </Text>
          <Blocks blocks={section.blocks} theme={theme} />
        </View>
      ))}
    </>
  );
}

/** Optional external resources, ending with the Conservancy read-more link. */
export function FeatureStoryLinks({ story }: { story: FeatureStory }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      {story.resources.length ? (
        <>
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
            Optional external resources
          </Text>
          {story.resources.map((resource) => (
            <ExternalLinkRow key={resource.url} {...resource} />
          ))}
        </>
      ) : null}
      <ExternalLinkRow
        label={READ_MORE_LABEL}
        url={story.readMore}
        note="Everything above is saved in the app and works offline."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: 16, gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
  figure: { gap: 6 },
  image: { width: '100%', borderRadius: 12 },
  caption: { fontSize: 14, lineHeight: 20 },
  credit: { fontSize: 12, lineHeight: 17 },
  battlefieldAction: { minHeight: 48, justifyContent: 'center', padding: 12, borderRadius: 12 },
  actionText: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  link: { minHeight: 44, justifyContent: 'center', gap: 4 },
  pressed: { opacity: 0.5 },
  linkText: { color: '#007aff', fontSize: 16, fontWeight: '600', lineHeight: 22 },
  linkNote: { fontSize: 13, lineHeight: 18 },
});
