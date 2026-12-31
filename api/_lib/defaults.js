// Default site data. Used when the database is empty (first run) and as a
// fallback for any fields that have not been saved yet.

const DEFAULT_ADMIN_PASSWORD = 'SirJay@2026!Secure#Admin$JAMB';

const DEFAULT_STORE = {
  settings: {
    general: {
      siteTitle: 'Sir Jay JAMB Services',
      heroHeadline: 'Your admission journey starts with the right preparation.',
      heroSubtext:
        'Get structured JAMB tutorials, practice questions, and guidance from Sir Jay. Learn consistently, test your knowledge, and prepare with confidence — now with seamless Paystack payments.',
      promoPrice: '3000',
      showPromo: 'yes',
    },
    payment: {
      paystackPublicKey: 'pk_live_456f9eef46c22ffa9c1f16d000f008926ca5c043',
      currency: 'NGN',
      enablePayments: 'yes',
      refPrefix: 'SJ_',
    },
    contact: {
      whatsappNumber: '2349022159796',
      whatsappNumber2: '2349154394285',
      displayPhone: '+234 902 215 9796',
      displayPhone2: '+234 915 439 4285',
      telegramHandle: '@jaysmoy',
      telegramLink: 'https://t.me/jaysmoy',
      whatsappChannel: 'https://whatsapp.com/channel/0029VbCDOT01NCrYT3VzsG41',
      supportEmail: 'support@sirjayjamb.com',
    },
    content: {
      faq1q: 'How do I get access to the private tutorials?',
      faq1a: 'Send an enquiry, confirm the current package and payment instructions, then receive access after payment is verified. You can also pay directly via Paystack on this page.',
      faq2q: 'Will I get access immediately after paying?',
      faq2a: "Access is granted after the administrator confirms your payment. We are working to automate this step through Paystack's payment verification system.",
      faq3q: 'Does JAMB assistance guarantee admission or a particular score?',
      faq3a: 'No. No service can honestly guarantee a JAMB score or admission. We provide guidance and support; results depend on the candidate and official admission decisions.',
      footerAbout: 'Prepare smart. Practise consistently. Move closer to your admission goal.',
    },
  },
  packages: [
    {
      id: 'pkg_tutorial',
      name: 'Private Tutorial Access',
      price: 3000,
      priceLabel: '',
      description:
        'Structured lessons across your selected JAMB subjects, with explanations and topic-by-topic guidance.',
      icon: '📚',
      status: 'active',
    },
    {
      id: 'pkg_cbt',
      name: 'CBT Practice & Mock Tests',
      price: null,
      priceLabel: 'Included',
      description:
        'Practise with objective questions, check your performance and identify topics that need more attention.',
      icon: '📝',
      status: 'active',
    },
    {
      id: 'pkg_support',
      name: 'Focused Learning Support',
      price: null,
      priceLabel: 'Enquire',
      description:
        'Get help understanding difficult topics and build a steady preparation routine.',
      icon: '🎯',
      status: 'enquiry',
    },
  ],
  enquiries: [],
};

module.exports = { DEFAULT_STORE, DEFAULT_ADMIN_PASSWORD };
