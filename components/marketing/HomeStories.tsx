import Image from 'next/image'
import Link from 'next/link'
import retail from '@/app/industries/[slug]/Replova-Dot-Retail.webp'
import restaurant from '@/app/industries/[slug]/Replova-Tap-Restaurant.png'
import hotel from '@/app/industries/[slug]/replova_tap_hotel_display.png'

const stories = [
  { name: 'Restaurants', slug: 'restaurants-cafes', photo: restaurant, title: 'A clearer pickup counter',
    body: 'Guests describe a long wait at pickup. A manager compares the comments with the handoff procedure, tests clearer shelf labels and watches for repeat mentions.' },
  { name: 'Hotels', slug: 'hotels-short-stays', photo: hotel, title: 'A room ready for arrival',
    body: 'Guests flag missed details at check-in. The team reviews the room checklist, assigns a final inspection and follows later comments about cleanliness.' },
  { name: 'Retail', slug: 'specialty-retail-stores', photo: retail, title: 'Help at the fitting room',
    body: 'Shoppers report difficulty finding help. A lead reviews the floor coverage plan, tests a new handoff and monitors feedback from that placement.' },
]

export function HomeStories() {
  return <div className="industry-stories">{stories.map(story => <article key={story.slug}>
    <Link href={'/industries/' + story.slug}><Image src={story.photo} alt={'Replova device placement for ' + story.name.toLowerCase()} sizes="(max-width: 700px) 90vw, 30vw" />
      <small>{story.name}</small><h3>{story.title} <span aria-hidden="true">↗</span></h3></Link>
    <p>{story.body}</p>
  </article>)}</div>
}
