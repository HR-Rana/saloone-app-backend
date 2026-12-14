const unsplash = (id, width = 1200) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;

/**
 * Starter catalogue. Prices are in the Stripe currency configured in .env
 * (USD by default) and durations are stored in minutes.
 */
const services = [
  {
    serviceName: "Signature Haircut & Styling",
    category: "Haircut & Styling",
    description:
      "A consultation-led haircut finished with a professional blow-dry and styling. Our stylists shape your hair to suit your face, lifestyle and texture.",
    price: 60,
    duration: 45,
    image: unsplash("1622286342621-4bd786c2447c"),
    status: "active",
  },
  {
    serviceName: "Blow Dry & Finish",
    category: "Haircut & Styling",
    description:
      "Smooth, bouncy or sleek - a salon-quality blow dry that holds its shape. Perfect before an event or a busy week.",
    price: 45,
    duration: 30,
    image: unsplash("1562322140-8baeececf3df"),
    status: "active",
  },
  {
    serviceName: "Beard Grooming & Hot Towel",
    category: "Haircut & Styling",
    description:
      "Shape, trim and condition your beard for a sharp, well-groomed look, finished with a hot towel and nourishing beard oil.",
    price: 35,
    duration: 25,
    image: unsplash("1621605815971-fbc98d665033"),
    status: "active",
  },
  {
    serviceName: "Global Hair Colour",
    category: "Hair Coloring",
    description:
      "From subtle highlights to bold global colour, our colourists blend salon-grade pigments for a rich, long-lasting shine that suits your skin tone.",
    price: 150,
    duration: 90,
    image: unsplash("1522337094846-8a818192de1f"),
    status: "active",
  },
  {
    serviceName: "Highlights & Balayage",
    category: "Hair Coloring",
    description:
      "Hand-painted, sun-kissed dimension with a gloss finish. Includes a colour consultation, toner and aftercare advice.",
    price: 190,
    duration: 120,
    image: unsplash("1519692933481-e162a57d6721"),
    status: "active",
  },
  {
    serviceName: "Deep Repair Hair Treatment",
    category: "Hair Treatment",
    description:
      "Target dryness, damage and dullness with a customised repairing treatment. We assess your hair and use strengthening actives for visible results.",
    price: 110,
    duration: 60,
    image: unsplash("1595476108010-b4d1f102b1b1"),
    status: "active",
  },
  {
    serviceName: "Hair Spa & Scalp Therapy",
    category: "Hair Treatment",
    description:
      "A nourishing hair spa with a relaxing scalp massage, steam therapy and deep conditioning to leave hair soft and smooth.",
    price: 80,
    duration: 45,
    image: unsplash("1540555700478-4be289fbecef"),
    status: "active",
  },
  {
    serviceName: "Glow Facial & Skincare",
    category: "Facial & Skincare",
    description:
      "A deep-cleansing facial that refreshes tired skin, unclogs pores and restores a natural glow using gentle, skin-friendly products.",
    price: 120,
    duration: 60,
    image: unsplash("1570172619644-dfd03ed5d881"),
    status: "active",
  },
  {
    serviceName: "Party Makeup",
    category: "Makeup",
    description:
      "A flawless, long-wear party look with skin prep, sculpted eyes and lashes. Designed to photograph beautifully all night.",
    price: 180,
    duration: 60,
    image: unsplash("1487412947147-5cebf100ffc2"),
    status: "active",
  },
  {
    serviceName: "Bridal Makeup Experience",
    category: "Makeup",
    description:
      "A complete bridal service including trial consultation, skin preparation and a look tailored to your outfit and jewellery.",
    price: 450,
    duration: 120,
    image: unsplash("1524504388940-b1c1722653e1"),
    status: "active",
  },
  {
    serviceName: "Classic Manicure",
    category: "Manicure & Pedicure",
    description:
      "Precise nail shaping, cuticle care and a long-lasting premium polish. Neat, polished hands with a finish you will love.",
    price: 45,
    duration: 30,
    image: unsplash("1604654894610-df63bc536371"),
    status: "active",
  },
  {
    serviceName: "Spa Pedicure",
    category: "Manicure & Pedicure",
    description:
      "Refresh tired feet with a soothing soak, gentle exfoliation, massage and a flawless polish.",
    price: 55,
    duration: 40,
    image: unsplash("1519014816548-bf5fe059798b"),
    status: "active",
  },
  {
    serviceName: "Aromatherapy Full Body Massage",
    category: "Spa & Massage",
    description:
      "Melt away stress with a full-body massage using warm aromatic oils. Our therapists adjust the pressure to leave you relaxed and re-energised.",
    price: 160,
    duration: 90,
    image: unsplash("1544161515-4ab6ce6db874"),
    status: "active",
  },
  {
    serviceName: "Hot Stone Massage",
    category: "Spa & Massage",
    description:
      "Warm basalt stones ease tension in the back, shoulders and legs while gentle massage restores circulation.",
    price: 190,
    duration: 75,
    image: unsplash("1600334089648-b0d9d3028eb2"),
    status: "active",
  },
];

module.exports = services;
