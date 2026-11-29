import type { StaticImageData } from 'next/image'
import type { FeaturedIndustrySlug } from '@/lib/industrySolutions'
import hotelDot from './replova_dot_hotel_display.png'
import hotelTap from './replova_tap_hotel_display.png'
import bobaShopDot from './Replova-Dot-Boba-Shop.png'
import bobaShopTap from './Replova-Tap-Boba-Shop.png'
import multifamilyDot from './Replova-Dot-Multifamily.png'
import multifamilyTap from './Replova-Tap-Multifamily.png'
import restaurantDot from './Replova-Dot-Restaurant.png'
import restaurantTap from './Replova-Tap-Restaurant.png'
import retailDot from './Replova-Dot-Retail.webp'
import retailTap from './Replova-Tap-Retail.webp'
import fitnessDot from './Replova-Dot-Fitness.webp'
import fitnessTap from './Replova-Tap-Fitness.webp'
import autoShopDot from './Replova-Dot-Auto-Service.webp'
import autoShopTap from './Replova-Tap-Auto-Service.webp'

type Figure = { photo: StaticImageData; product: 'Replova Dot' | 'Replova Tap'; placement: string; alt: string; caption: string }
type PhotoSection = { heading: string; intro?: string[]; figures: [Figure, Figure] }

export const industryPhotos: Record<FeaturedIndustrySlug, PhotoSection> = {
  'hotels-short-stays': {
    heading: 'In the guest room',
    intro: [
      'Alongside your surveys and front desk conversations, Dot and Tap give guests a place to share a detail during their stay. Each NFC tag stores a link configured for your property. Guests tap with a compatible phone, open the link in their browser and send a rating with an optional comment. No app download or guest account is required.',
      'Submissions go to your property’s Replova inbox. Your team can read what guests wrote before deciding what to raise with housekeeping or add to the maintenance list.',
    ],
    figures: [
      { photo: hotelDot, product: 'Replova Dot', placement: 'Room entry', alt: 'Round Replova Dot mounted beside the light switch at a hotel room entrance.', caption: 'A four-inch disc beside the light switch gives guests a place to tap on their way in or out.' },
      { photo: hotelTap, product: 'Replova Tap', placement: 'Bedside', alt: 'Replova Tap placard on the nightstand between two hotel beds.', caption: 'A 5 × 7-inch placard on the nightstand lets guests leave feedback while they settle in.' },
    ],
  },
  'boba-tea-shops': {
    heading: 'In the tea shop',
    figures: [
      {
        photo: bobaShopDot, product: 'Replova Dot', placement: 'Café table corner',
        alt: 'Round Replova Dot on the corner of a wooden café table beside a cup of milk tea.',
        caption: 'Guests can leave a note about their drink while they sit at the table.',
      },
      {
        photo: bobaShopTap, product: 'Replova Tap', placement: 'Self-service straw counter',
        alt: 'Replova Tap placard beside a straw holder and napkins at a tea shop counter.',
        caption: 'Guests picking up a straw can share how ordering and pickup went.',
      },
    ],
  },
  'apartment-communities': {
    heading: 'Around the community',
    figures: [
      {
        photo: multifamilyDot, product: 'Replova Dot', placement: 'Resident lounge table',
        alt: 'Round Replova Dot beside keys on a wooden table in a resident lounge.',
        caption: 'Residents can share what they enjoy about the lounge or what would make it more useful.',
      },
      {
        photo: multifamilyTap, product: 'Replova Tap', placement: 'Mailbox ledge',
        alt: 'Replova Tap placard on a ledge beside resident mailboxes and an envelope.',
        caption: 'A stop to collect the mail gives residents a moment to comment on daily life in the building.',
      },
    ],
  },
  'restaurants-cafes': {
    heading: 'In the restaurant',
    figures: [
      {
        photo: restaurantDot, product: 'Replova Dot', placement: 'Dining table corner',
        alt: 'Round Replova Dot on the corner of a set dining table beside a folded napkin.',
        caption: 'Diners can leave a comment about a dish or the service while they’re still at the table.',
      },
      {
        photo: restaurantTap, product: 'Replova Tap', placement: 'Sideboard beside the mints',
        alt: 'Replova Tap placard on a restaurant sideboard beside a dish of after-dinner mints.',
        caption: 'Guests can share a detail about the meal as they pick up a mint on their way out.',
      },
    ],
  },
  'specialty-retail-stores': {
    heading: 'On the shop floor',
    figures: [
      {
        photo: retailDot, product: 'Replova Dot', placement: 'Accessories display table',
        alt: 'Round Replova Dot on a wooden display table beside sunglasses and a folded sweater.',
        caption: 'Shoppers browsing the display can mention a style they like or a size they hoped to find.',
      },
      {
        photo: retailTap, product: 'Replova Tap', placement: 'Bag-packing counter',
        alt: 'Replova Tap placard beside a paper shopping bag on a retail counter.',
        caption: 'Shoppers can leave a note while a purchase is being packed.',
      },
    ],
  },
  'fitness-studios': {
    heading: 'Inside the club',
    figures: [
      {
        photo: fitnessDot, product: 'Replova Dot', placement: 'Bottle-refill shelf',
        alt: 'Round Replova Dot on a shelf beside a water bottle and a gym refill station.',
        caption: 'Members can comment on a class or a piece of equipment while they refill their bottle.',
      },
      {
        photo: fitnessTap, product: 'Replova Tap', placement: 'Self-service towel counter',
        alt: 'Replova Tap placard beside folded white towels overlooking a gym floor.',
        caption: 'The towel counter gives members a place to share feedback before or after a workout.',
      },
    ],
  },
  'auto-repair-quick-lube': {
    heading: 'At the service shop',
    figures: [
      {
        photo: autoShopDot, product: 'Replova Dot', placement: 'Waiting-room side table',
        alt: 'Round Replova Dot beside a magazine on a waiting-room table overlooking a service bay.',
        caption: 'Drivers can share how well they understood an estimate or a service update while they wait.',
      },
      {
        photo: autoShopTap, product: 'Replova Tap', placement: 'Key-pickup counter',
        alt: 'Replova Tap placard beside a tray holding a car key at the service counter.',
        caption: 'Drivers collecting their keys can say what was clear about the work and what questions remain.',
      },
    ],
  },
}
