import type { FeaturedIndustrySlug } from './industrySolutions'

const entries: Record<FeaturedIndustrySlug, readonly [string,string][]> = {
  'boba-tea-shops': [
    ['Where should a tea shop put a Replova Tap?', 'Put one at drink pickup so guests can comment after they receive their order. Use a separate Dot by the seating area if you want to distinguish pickup from in-store visits.'],
    ['Can guests comment on sweetness, toppings or wait time?', 'Yes. Guests can add a comment to their rating. Use recurring mentions to see whether to review recipe consistency, substitutions or how pickup is handled.'],
    ['Can I see which tea shop location received the feedback?', 'Yes. Each device is assigned to a location, so you can compare what guests mention at each shop.'],
  ],
  'hotels-short-stays': [
    ['Where can guests give feedback during a hotel stay?', 'A lobby Tap works for check-in and checkout, while a Dot in a shared amenity can collect feedback about that area. Guests open the form in their phone browser.'],
    ['Can I separate comments about check-in from amenity feedback?', 'Yes. Name the devices by placement and filter your feedback by device. Guests can mention any part of their stay in the comment.'],
    ['Do guest comments get posted as public hotel reviews?', 'Feedback from Dot and Tap goes to your private workspace inbox. A guest can still choose to leave a public review separately.'],
  ],
  'apartment-communities': [
    ['Where can residents share feedback about common areas?', 'Place a Dot near the amenity entrance or a Tap at the leasing office. Give each device a placement name so your team knows where the response came from.'],
    ['Can we compare resident feedback across properties?', 'Yes. Assign each device to its property and use the location filter to see recurring topics separately.'],
    ['Can a resident use Replova to request emergency maintenance?', 'Keep your established emergency and work-order channels available. Use Replova to review feedback about maintenance communication and recurring problems.'],
  ],
  'restaurants-cafes': [
    ['Where should we collect dine-in and takeout feedback?', 'Try a Tap at the takeaway counter and a Dot in the dining area. Distinct placement names help you compare order pickup with the dine-in experience.'],
    ['Can diners mention food, service or order accuracy?', 'Yes. Diners can leave a rating and a comment after their order. Group recurring comments before deciding what to fix.'],
    ['Can café guests leave feedback without signing in?', 'Yes. Tapping or scanning opens a browser form, and guests can submit just a rating if they prefer.'],
  ],
  'specialty-retail-stores': [
    ['Can shoppers leave feedback without buying anything?', 'Yes. Place a Tap near the exit if you want to hear why shoppers walked away, alongside checkout feedback from customers who purchased.'],
    ['Can we track comments about stock or fitting rooms separately?', 'Name each device for its placement and use the device filter. Shoppers can also explain what was missing or hard to find in the comment.'],
    ['Can multiple stores compare the same recurring concern?', 'Yes. Assign devices to their stores, then use the location filter and Themes to compare recurring feedback.'],
  ],
  'fitness-studios': [
    ['Where should a studio collect member feedback?', 'Place a Tap at the front desk and a Dot near the studio or equipment area. Members can comment after a class or workout while the experience is fresh.'],
    ['Can members comment on scheduling, equipment or instructors?', 'Yes. Members can submit a comment with their rating. Your team can review what comes up repeatedly and open the original comments for context.'],
    ['Do members need a studio app or account?', 'Members tap or scan the tag to open the feedback form in their phone browser.'],
  ],
  'auto-repair-quick-lube': [
    ['Where should a repair shop collect feedback?', 'Place a Tap at vehicle pickup or checkout, where drivers can comment on their completed visit. Use a separate placement for after-hours drop-off.'],
    ['Can drivers comment on estimates, updates or turnaround?', 'Yes. A driver can add a private comment about the quote, work or communication. Group repeated concerns to decide which process to review.'],
    ['Can we compare different shops or service desks?', 'Yes. Assign devices to their shop and name each placement so you can filter feedback by location and device.'],
  ],
}

export const industryFaqs = Object.fromEntries(Object.entries(entries).map(([key, rows]) =>
  [key,rows.map(([question,answer])=>({question,answer}))])) as Record<FeaturedIndustrySlug, {question:string;answer:string}[]>
