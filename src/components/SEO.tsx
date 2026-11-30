import { Helmet } from "react-helmet-async";

interface SEOProps {
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  ogType?: "website" | "article";
  noIndex?: boolean;
  jsonLd?: object | object[];
}

const BASE_URL = "https://syncmates.in";
const DEFAULT_IMAGE = `${BASE_URL}/logo.png`;
const SITE_NAME = "SyncMates";

export function SEO({
  title = "SyncMates — Plan Together, Stay in Sync",
  description = "The social scheduling app for friend groups. Find common free time, create events, and coordinate plans — no more endless group chats.",
  canonical,
  ogImage = DEFAULT_IMAGE,
  ogType = "website",
  noIndex = false,
  jsonLd,
}: SEOProps) {
  const fullTitle = title.includes("SyncMates") ? title : `${title} | SyncMates`;
  const canonicalUrl = canonical ? `${BASE_URL}${canonical}` : BASE_URL;

  const schemas = jsonLd
    ? Array.isArray(jsonLd)
      ? jsonLd
      : [jsonLd]
    : [];

  return (
    <Helmet>
      {/* Primary */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {noIndex && <meta name="robots" content="noindex, nofollow" />}
      <link rel="canonical" href={canonicalUrl} />

      {/* Open Graph */}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="en_IN" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@SyncMates" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />

      {/* JSON-LD structured data */}
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
}

// ── Pre-built JSON-LD schemas ────────────────────────────────────────────────

export const webAppSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "SyncMates",
  url: "https://syncmates.in",
  description:
    "Social scheduling app for friend groups. Find common free time, create events, and coordinate plans together.",
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web, iOS, Android",
  offers: [
    {
      "@type": "Offer",
      name: "Free Plan",
      price: "0",
      priceCurrency: "INR",
      description: "Up to 10 friends, 20 events/month",
    },
    {
      "@type": "Offer",
      name: "Pro Plan",
      price: "99",
      priceCurrency: "INR",
      description: "Unlimited friends, unlimited events, premium features",
    },
  ],
  featureList: [
    "Find common free time with friends",
    "Group event scheduling",
    "Real-time notifications",
    "Shared task lists",
    "Event templates",
    "Google Calendar sync",
    "AI event assistant",
  ],
  screenshot: "https://syncmates.in/logo.png",
  creator: {
    "@type": "Organization",
    name: "SyncMates",
    url: "https://syncmates.in",
  },
};

export const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "SyncMates",
  url: "https://syncmates.in",
  logo: "https://syncmates.in/logo.png",
  sameAs: [],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    url: "https://syncmates.in",
  },
};

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "SyncMates",
  url: "https://syncmates.in",
  description: "Social scheduling app for friend groups.",
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: "https://syncmates.in/auth?ref={search_term_string}",
    },
    "query-input": "required name=search_term_string",
  },
};

export const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is SyncMates?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "SyncMates is a social scheduling app that helps friend groups find common free time, create events, and coordinate plans — without endless group chats.",
      },
    },
    {
      "@type": "Question",
      name: "Is SyncMates free to use?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes! SyncMates has a free plan that lets you add up to 10 friends and create 20 events per month. The Pro plan at ₹99/month unlocks unlimited friends and events.",
      },
    },
    {
      "@type": "Question",
      name: "How does SyncMates find common free time?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "SyncMates overlays everyone's availability in a visual 7-day grid. Green means free, red means busy. You can instantly see when your whole group is available and create an event in one click.",
      },
    },
    {
      "@type": "Question",
      name: "Does SyncMates work on mobile?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes, SyncMates is a Progressive Web App (PWA) that works on any device — phone, tablet, or desktop. You can install it on your home screen for a native app experience.",
      },
    },
    {
      "@type": "Question",
      name: "Does SyncMates sync with Google Calendar?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes, SyncMates supports Google Calendar sync so your events appear in both apps automatically.",
      },
    },
  ],
};

export const pricingSchema = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "SyncMates Pro",
  description: "Unlimited group scheduling — unlimited friends, unlimited events, all premium features.",
  brand: {
    "@type": "Brand",
    name: "SyncMates",
  },
  offers: {
    "@type": "Offer",
    url: "https://syncmates.in/pricing",
    priceCurrency: "INR",
    price: "99",
    priceValidUntil: "2027-12-31",
    availability: "https://schema.org/InStock",
    name: "SyncMates Pro — Monthly",
  },
};
