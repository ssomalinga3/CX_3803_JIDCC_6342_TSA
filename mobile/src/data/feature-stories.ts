import type { SymbolLayerProps } from '@maplibre/maplibre-react-native';
import type { ImageRequireSource } from 'react-native';

import poiMedia from './poi-media.json';

/**
 * Visitor-facing stories for points of interest, written from the Cascade
 * Springs Nature Conservancy's public website. Keyed by the stable source
 * feature ID from data/cascade-springs-gis, like feature-models.ts. Text is
 * paraphrased; every image is a bundled, optimized copy listed in
 * poi-media.json with its original URL and credit. Sources and review notes:
 * docs/development/poi-stories.md.
 */

/** Label of the closing link on every story; it opens only when tapped. */
export const READ_MORE_LABEL = 'Read more on the Cascade Springs Nature Conservancy website';

export type MediaId = (typeof poiMedia.media)[number]['id'];

// Static requires so Metro bundles each image for offline use.
const mediaSources: Record<MediaId, ImageRequireSource> = {
  'springhouse-facade': require('../../assets/poi/springhouse-facade.webp'),
  'boilerhouse-shed': require('../../assets/poi/boilerhouse-shed.webp'),
  'cascade-falls': require('../../assets/poi/cascade-falls.webp'),
  'ravine-before': require('../../assets/poi/ravine-before.webp'),
  'frog-pond': require('../../assets/poi/frog-pond.webp'),
  'trail-map-2020-springs': require('../../assets/poi/trail-map-2020-springs.webp'),
  'utoy-creek-battlefield-map': require('../../assets/poi/utoy-creek-battlefield-map.webp'),
  'utoy-creek-1864-map': require('../../assets/poi/utoy-creek-1864-map.webp'),
};

export type StoryImage = {
  id: MediaId;
  source: ImageRequireSource;
  aspectRatio: number;
  /** Describes what the image shows, for screen readers. */
  alt: string;
  caption: string;
  credit: string;
  /** Original public URL of the image or document. */
  sourceUrl: string;
};

export type StoryBlock = { text: string } | { image: StoryImage };

export type StoryLink = {
  label: string;
  url: string;
  /** Why a visitor might open it, shown with the link. */
  note: string;
};

export type FeatureStory = {
  title: string;
  /** What a visitor can see and why it matters; always shown first. */
  lead: StoryBlock[];
  /** Optional detail such as “What to look for” or “History”. */
  sections: { heading: string; blocks: StoryBlock[] }[];
  /** Optional external resources such as full reports. */
  resources: StoryLink[];
  /** Most relevant original public page on the Conservancy website. */
  readMore: string;
};

function image(id: MediaId, alt: string, caption: string): { image: StoryImage } {
  const entry = poiMedia.media.find((item) => item.id === id)!;
  return {
    image: {
      id,
      source: mediaSources[id],
      aspectRatio: entry.width / entry.height,
      alt,
      caption,
      credit: entry.credit,
      sourceUrl: entry.source.url,
    },
  };
}

const text = (value: string) => ({ text: value });

const HISTORY_ARTICLE: StoryLink = {
  label: '“Cascade Springs: An Atlanta Urban Spa” (1987)',
  url: 'https://cascadespringsnature.org/3d-flip-book/cascade-springs-an-atlanta-urban-spa-by-russel-a-zaring/',
  note: 'Optional external resource. Russell A. Zaring’s Atlanta History article, reposted by the Conservancy, is the main source for this history and includes period photographs and advertisements. It opens as a 15-page flipbook of a 21 MB PDF.',
};

const TRAIL_MAP_NOTE =
  'Routes have changed since 2020, so use the live map, not this drawing, to find your way.';

const stories = new Map<string, FeatureStory>([
  [
    // Spring No. 2 and its 1910 springhouse; see feature-models.ts for why the
    // "Spring" annotation, not "Frog Pond / Spring", marks it.
    'cascade-map-a5fbda05ca7ec64e',
    {
      title: 'Springhouse',
      lead: [
        text(
          'This small stone springhouse covers one of the preserve’s three natural springs. It was built in 1910, when water from this spring was bottled and sold across Atlanta, and it has become an icon of the preserve.',
        ),
        text(
          'A 200-foot raised boardwalk leads to it across soft, wet ground. The Conservancy built it in 2019 to the federal accessibility (ADA) standard, to protect the stream bank and give visitors a safe way to reach the springhouse.',
        ),
        image(
          'springhouse-facade',
          'Close view of the springhouse front: a curved, moss-covered stone gable above an arched opening, set in rough stone and concrete.',
          'The springhouse front, with its curved gable and arched opening.',
        ),
      ],
      sections: [
        {
          heading: 'What to look for',
          blocks: [
            text(
              'The curved gable and arched opening on the front. The same shapes appear in a photograph taken soon after the springhouse was finished in 1910.',
            ),
            text(
              'Steps leading down to the spring, and stone retaining walls curving into the hillside behind it. Inside, a concrete basin collected the water, and valves held it back so it could be bottled more easily.',
            ),
            text(
              'The 3D model at the top of this page shows the springhouse and its approach steps. Drag to turn it.',
            ),
          ],
        },
        {
          heading: 'History',
          blocks: [
            text(
              'John H. Zaring bought the springs property at a sheriff’s auction in 1909. He focused on the larger of the two springs used for drinking water and, in 1910, built this springhouse over it.',
            ),
            text(
              'At the time, much of Atlanta’s public water was unsafe. Zaring leased the bottling rights to others, who sold the water as Cascade Spring Water and delivered it around the city in five-gallon bottles. A 1913 state survey found the spring water very low in minerals, flowing about five gallons a minute, and clean and well kept.',
            ),
            text(
              'From 1917 the springs were the center of a small resort with an inn, a dance pavilion and camping bungalows. Demand for bottled water fell as the city’s water improved, and bottling ended by the early 1950s.',
            ),
            text(
              'Local residents, led mostly by women, campaigned to keep the land from being developed. The City of Atlanta bought it in 1979 to create the Cascade Springs Nature Preserve.',
            ),
            text(
              'The 1987 history article reproduces the 1910 photograph mentioned above. It shows John Zaring and a group of visitors sampling the water in front of the new springhouse.',
            ),
          ],
        },
        {
          heading: 'Where it is',
          blocks: [
            image(
              'trail-map-2020-springs',
              'Section of a colorful trail map. Cascade Road runs along the top. Labels mark the Trailhead, Pump House, Spring House, Cascade Falls, Frog Pond natural Spring, Quarry and Outdoor Classroom, with the yellow Spring Trail, blue Utoy Creek Trail and green Terrace Trail.',
              `This section of the Conservancy’s 2020 trail map shows the Spring House where the yellow Spring Trail meets the blue Utoy Creek Trail, beside Turkey Foot Creek and a short walk from the trailhead. Cascade Falls is at the northeast end of the Spring Trail. ${TRAIL_MAP_NOTE}`,
            ),
          ],
        },
      ],
      resources: [HISTORY_ARTICLE],
      readMore: 'https://cascadespringsnature.org/the-springhouse-boardwalk/',
    },
  ],
  [
    'csnp-pdf-poi-boilerhouse',
    {
      title: 'Boilerhouse and Greenhouse Ruins',
      lead: [
        text(
          'A weathered shed here still holds a large steel boiler, and the ruins of commercial greenhouses are nearby. For more than sixty years, the Zaring family grew flowers at Cascade Springs in greenhouses kept warm through the winter by boiler heat.',
        ),
        text(
          'The Conservancy counts the greenhouses among the many ways people have shaped this land, from pre-Columbian engineering and 1800s terrace farming to the 20th century.',
        ),
        image(
          'boilerhouse-shed',
          'A dark, weathered shed among trees, with board walls, concrete-block corners, graffiti, a tall metal flue, and rough stone steps beside it.',
          'The boilerhouse shed, with its board walls, concrete-block corners and a tall metal flue.',
        ),
      ],
      sections: [
        {
          heading: 'What to look for',
          blocks: [
            text(
              'Through the shed’s wide opening you can see the boiler’s long steel casing on a brick base. The firebox doors, pipes and valves are still in place at the front. The boiler has been identified as a Kewanee.',
            ),
            text(
              'The 3D model at the top of this page shows the boiler without the shed. Drag to turn it and look at the firebox.',
            ),
            text(
              'The Conservancy encourages Leave No Trace. Please leave the boiler and any old fittings or artifacts as you find them.',
            ),
          ],
        },
        {
          heading: 'History',
          blocks: [
            text(
              'Before buying Cascade Springs in 1909, John H. Zaring worked for a plant nursery in Florida. One small greenhouse already stood on the property. He built the business up to six large greenhouses with their own spring-water supply and boiler heating, so flowers could be grown all year.',
            ),
            text(
              'The greenhouses grew chrysanthemums, carnations, geraniums and violets, along with seasonal plants such as poinsettias and Easter lilies. In the late 1920s, people visiting the springs could tour the greenhouses and buy shrubs and flowers.',
            ),
            text(
              'Zaring’s son, John Zaring Jr., took over the business in 1953. He ran it until 1972, when the aging greenhouses had to close.',
            ),
            text(
              'The 1987 history article includes a 1940s photograph of John Zaring Sr. sitting among potted plants in what remained of the nursery.',
            ),
            text(
              'The sources reviewed do not say when this boiler was installed or which greenhouses it heated.',
            ),
          ],
        },
        {
          heading: 'Plans for the ruins',
          blocks: [
            text(
              'A 2018 community vision for the preserve suggested turning the greenhouse ruins into an outdoor dining area or a children’s garden, and residents also proposed a pavilion or learning center there. The Conservancy’s 2024 wayfinding concept proposes interpretive signs about the greenhouse ruins in the nearby meadow. These are proposals, not finished projects.',
            ),
          ],
        },
      ],
      resources: [HISTORY_ARTICLE],
      // The About page carries the Conservancy's history section, which embeds
      // the 1987 article.
      readMore: 'https://cascadespringsnature.org/about/',
    },
  ],
  [
    'csnp-pdf-poi-waterfall',
    {
      title: 'Cascade Falls',
      lead: [
        text(
          'Cascade Falls is the preserve’s best-known sight. A stream spills over ledges of rock into a pool, then runs on through a wooded ravine.',
        ),
        text(
          'The falls gave the surrounding Cascade community its name, and streets, schools and businesses nearby still carry it. Many visitors come to the preserve just to see them.',
        ),
        image(
          'cascade-falls',
          'A small waterfall pouring over a broad, moss-covered rock ledge in two streams into a dark pool, with ferns and vines above.',
          'Cascade Falls, spilling over layered rock ledges into the pool below.',
        ),
      ],
      sections: [
        {
          heading: 'What to look for',
          blocks: [
            text(
              'Layers of rock that the water steps down over. After heavy rain the falls run fast and turn muddy brown.',
            ),
            text(
              'The ravine below the falls, with its springs and wooded slopes. Near the falls is a second, smaller springhouse. It had collapsed and was overgrown until the Conservancy and its partners began restoring it in 2021, adding a stone crossing to reach it.',
            ),
            text(
              'Bare tree roots and worn, steep banks. Decades of people walking wherever they liked have washed away the soil. Please stay on marked paths and steps so these banks can recover.',
            ),
            image(
              'ravine-before',
              'A dirt path along a steep wooded slope, with exposed tree roots and bare, eroded ground. Three people stand on the path.',
              'Eroded banks along the Cascade Ravine near the waterfall, before construction of the Cascade Ravine Walk began.',
            ),
          ],
        },
        {
          heading: 'Visiting now',
          blocks: [
            text(
              'Construction of the Cascade Ravine Walk began on July 6, 2026. It is planned to add stone steps, durable walking surfaces and platforms along the ravine, so people can reach the falls safely while the damaged slopes heal. Crews work mostly by hand, and the preserve stays open during construction. Follow posted signs and crew directions near work areas.',
            ),
          ],
        },
        {
          heading: 'History',
          blocks: [
            text(
              'Long before the preserve, these springs and forests were part of the homelands of Indigenous peoples. A 1987 history says the springs lay along the old Sandtown Trail, traveled by Creek people, and were apparently a major water source for Native people in the 1820s.',
            ),
            text(
              'During the Civil War, the waterfalls and springs were at the center of the Battle of Utoy Creek.',
            ),
            text(
              'From 1917 a small resort grew up around the falls and springs. A dance pavilion stood over the cascading stream, and camping bungalows lined the stream below the waterfalls.',
            ),
            text(
              'By 2023, more than 250 people visited the preserve each day, many of them to see the falls. Their footsteps eroded the banks around the waterfall, which led the Conservancy and its partners, with funding from Park Pride, to plan safer access to the falls.',
            ),
          ],
        },
        {
          heading: 'Where it is',
          blocks: [
            image(
              'trail-map-2020-springs',
              'Section of a colorful trail map. Cascade Road runs along the top. Labels mark the Trailhead, Pump House, Spring House, Cascade Falls, Frog Pond natural Spring, Quarry and Outdoor Classroom, with the yellow Spring Trail, blue Utoy Creek Trail and green Terrace Trail.',
              `This section of the Conservancy’s 2020 trail map shows Cascade Falls in the northeast corner of the preserve, near Cascade Road, at the far end of the yellow Spring Trail. ${TRAIL_MAP_NOTE}`,
            ),
          ],
        },
      ],
      resources: [],
      readMore: 'https://cascadespringsnature.org/cascade-ravine-walk-3/',
    },
  ],
  [
    'csnp-pdf-poi-wildlife-frog-pond',
    {
      title: 'Frog Pond / Spring',
      lead: [
        text(
          'This pond is one of the preserve’s three natural springs. The other two are covered by stone springhouses; this one is open water, where frogs live.',
        ),
        text(
          'The map marks it as a wildlife viewing area. Frogs are a good sign of a healthy habitat: they need clean water, and a drop in their numbers can warn of pollution or damage to their surroundings.',
        ),
        image(
          'frog-pond',
          'A frog sitting on a fallen branch at the edge of clear, shallow water with leaves and algae.',
          'A frog on a branch at the water’s edge. The Conservancy uses this photo for its Frog Pond Spring Restoration project.',
        ),
      ],
      sections: [
        {
          heading: 'What to look for',
          blocks: [
            text(
              'Frogs resting on logs and at the water’s edge. Watch quietly from the bank so you do not disturb them.',
            ),
          ],
        },
        {
          heading: 'Restoration',
          blocks: [
            text(
              'In 2022 the Conservancy worked with the West Atlanta Watershed Alliance and the Pi Alpha Omega Chapter of Alpha Kappa Alpha Sorority to restore the pond’s habitat for aquatic life.',
            ),
          ],
        },
        {
          heading: 'Where it is',
          blocks: [
            image(
              'trail-map-2020-springs',
              'Section of a colorful trail map. Cascade Road runs along the top. Labels mark the Trailhead, Pump House, Spring House, Cascade Falls, Frog Pond natural Spring, Quarry and Outdoor Classroom, with the yellow Spring Trail, blue Utoy Creek Trail and green Terrace Trail.',
              `This section of the Conservancy’s 2020 trail map labels the pond “Frog Pond natural Spring”, at the end of a short spur off the blue Utoy Creek Trail. ${TRAIL_MAP_NOTE}`,
            ),
          ],
        },
      ],
      resources: [],
      readMore: 'https://cascadespringsnature.org/frog-pond-spring-restoration/',
    },
  ],
  [
    // A curated interpretive point (data/cascade-springs-gis/interpretive-points.geojson).
    'csnc-interpretive-battle-of-utoy-creek',
    {
      title: 'Battle of Utoy Creek',
      lead: [
        text(
          'In August 1864, Union and Confederate armies fought across this ground. Confederate troops dug in along the wooded ridge south of Cascade Road, and faint traces of their earthworks still run along the ridge trail here.',
        ),
        text(
          'The battle was part of the Atlanta campaign. Union General William T. Sherman was trying to reach the railroad at East Point that supplied Atlanta.',
        ),
        image(
          'utoy-creek-battlefield-map',
          'Topographic map of southwest Atlanta with a black outline for the battlefield study area and a red outline for the core area. Cascade Springs Nature Preserve is labelled inside the red outline, near its left side.',
          'A 2010 National Park Service map of the Utoy Creek battlefield. The preserve, labelled at the left, lies entirely inside the red battlefield core area, where the main fighting took place.',
        ),
      ],
      sections: [
        {
          heading: 'What to look for',
          blocks: [
            text(
              'Long, shallow ditches and low mounds that follow the hillside below the ridge trail. These are worn-down rifle pits and trenches. Wider hollows on high points may mark artillery positions.',
            ),
            text(
              'A 2016 historical marker near the parking lot describes the fighting here. Two older state markers stand on Cascade Avenue at the northeast corner of the preserve.',
            ),
            text(
              'Please leave the ground as you find it. Digging or using metal detectors to hunt for relics destroys what is left of the site.',
            ),
          ],
        },
        {
          heading: 'History',
          blocks: [
            text(
              'On August 6, 1864, Union troops of General John Schofield’s army attacked south from Sandtown Road, today’s Cascade Road. General William Bate’s Confederate division, including Kentucky’s “Orphan Brigade”, held the ridge behind felled trees and log barricades and drove the assault back with heavy Union losses.',
            ),
            text(
              'Bate pulled back only after other Union troops came around his left flank from the direction of Cascade Springs. Union forces then dug in nearby and stayed until late August.',
            ),
            text(
              'The battle was inconclusive. The railroad stayed in Confederate hands for the moment, and Sherman turned to a siege of Atlanta. Sources give different casualty counts, but all put Union losses well above Confederate losses.',
            ),
            text(
              'This marker stands on the ridge trail, near where trail guides describe surviving earthworks. It marks the area, not a single surveyed position.',
            ),
          ],
        },
        {
          heading: 'Reading the 1864 map',
          blocks: [
            image(
              'utoy-creek-1864-map',
              'Hand-drawn 1864 map in brown ink with red and blue lines of entrenchments, scattered farm names, mills and roads, and a blue-lined road labelled Sandtown Road running diagonally across the lower half.',
              'Part of an 1864 U.S. Army engineers’ map of the siege of Atlanta. Union lines are drawn in red and Confederate lines in blue; Sandtown Road, now Cascade Road, runs diagonally across the lower half. It shows how close the two lines were, but it predates today’s streets, so use it as a picture of the battle, not a guide to this spot.',
            ),
          ],
        },
      ],
      resources: [
        {
          label: 'Utoy Creek on the American Battlefield Trust website',
          url: 'https://www.battlefields.org/learn/civil-war/battles/utoy-creek',
          note: 'Optional external resource. A short account of the battle and its place in the Atlanta campaign, from a national battlefield preservation group.',
        },
      ],
      // The Conservancy's history section (About page) covers the land's past;
      // it has no page dedicated to the battle.
      readMore: 'https://cascadespringsnature.org/about/',
    },
  ],
]);

/** `id` is a snapshot feature ID (`${layerId}/${sourceFeatureId}`, see gis.ts). */
export function featureStory(id: string): FeatureStory | undefined {
  for (const [sourceId, story] of stories) if (id.endsWith(`/${sourceId}`)) return story;
}

/** Every story by source feature ID, for checks and documentation. */
export const featureStories: ReadonlyMap<string, FeatureStory> = stories;

/**
 * MapLibre `text-field` expression for landmark names: a feature with a story
 * is labelled with the story title (e.g. “Springhouse” instead of the source
 * “Spring (My Maps annotation)”); every other feature keeps its source name.
 * `featureIds` are snapshot IDs. The source name stays in the detail sheet.
 */
type TextField = NonNullable<NonNullable<SymbolLayerProps['layout']>['text-field']>;

export function storyLabelField(featureIds: readonly string[]): TextField {
  const pairs = featureIds.flatMap((id) => {
    const story = featureStory(id);
    return story ? [id, story.title] : [];
  });
  return (
    pairs.length ? ['match', ['id'], ...pairs, ['get', 'name']] : ['get', 'name']
  ) as TextField;
}
