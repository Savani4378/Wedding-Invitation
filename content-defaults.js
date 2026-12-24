/*
 * content-defaults.js — single source of truth for every editable string
 * on the invitation. Loaded by the browser (index.html, admin.html) as
 * window.DEFAULT_CONTENT and by the serverless API (api/*.js) via require().
 *
 * The live, admin-edited copy lives in Neon (table: site_content).
 * This file is only the factory default / offline fallback.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.DEFAULT_CONTENT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    couple: {
      groom: 'Milan',
      bride: 'Purvisha',
      groomGu: 'મિલન',
      brideGu: 'પૂર્વિશા',
      groomFather: 'Mr. Mukesh Savani',
      groomMother: 'Mrs. Manula Savani',
      brideFather: 'Mr. Vikram Murja',
      brideMother: 'Mrs. Kavita Murja',
      groomFatherGu: 'શ્રી મુકેશ સવાણી',
      groomMotherGu: 'શ્રીમતી મનુલા સવાણી',
      brideFatherGu: 'શ્રી વિક્રમ મુરજા',
      brideMotherGu: 'શ્રીમતી કવિતા મુરજા',
      hashtag: '#MilanWedsPurvisha',
      closingLine: 'With love, the Savani & Murja families'
    },
    wedding: {
      /* ISO instants that drive the countdown + .ics downloads */
      weddingISO: '2027-02-28T22:30:00+05:30',
      calStartISO: '2027-02-28T19:00:00+05:30',
      calEndISO: '2027-02-28T23:30:00+05:30',
      /* display strings for the pull-to-reveal scroll */
      weekday: 'Sunday',
      day: '28',
      month: 'February',
      monthNum: '02',
      city: 'Surat',
      year: '2027',
      pherasLabel: 'Pheras at 10:30 pm',
      displayDate: '28 February 2027'
    },
    reception: {
      startISO: '2027-03-01T20:00:00+05:30',
      endISO: '2027-03-01T23:00:00+05:30',
      dateLabel: 'Monday, 1 March 2027',
      line1: '8:00 pm onwards · Dinner & dance',
      line2: 'Sheesh Mahal, Raj Vilas Palace',
      location: 'Sheesh Mahal, Raj Vilas Palace, Surat',
      dressCode: 'Black Tie & Sarees'
    },
    venue: {
      name: 'Raj Vilas Palace',
      address: 'Raj Vilas Palace, Surat, Gujarat',
      mapsSearchUrl: 'https://www.google.com/maps/search/?api=1&query=Raj+Vilas+Palace+Surat+Gujarat',
      mapsDirUrl: 'https://www.google.com/maps/dir/?api=1&destination=Raj+Vilas+Palace+Surat+Gujarat'
    },
    events: [
      {
        icon: 'mata',
        when: 'Fri · 26 Feb · 10:00 AM',
        name: 'Mata Pujan',
        where: 'Savani Residence, Malviya Nagar',
        dressLabel: 'Dress Code',
        dressValue: 'Traditional wear',
        swatch: '#e8d5ae',
        gradient: 'radial-gradient(90px 70px at 30% 18%,rgba(255,215,140,.85),transparent 70%),radial-gradient(70px 55px at 72% 26%,rgba(255,160,90,.7),transparent 70%),linear-gradient(180deg,#ffb26b 0%,#ef6a44 40%,#fff3f0 66%,#ffffff 100%)'
      },
      {
        icon: 'haldi',
        when: 'Fri · 26 Feb · 3:00 PM',
        name: 'Haldi',
        where: 'Garden Lawns, Raj Vilas Palace',
        dressLabel: 'Dress Code',
        dressValue: 'Wear yellow',
        swatch: '#ffcf3d',
        gradient: 'radial-gradient(100px 75px at 50% 12%,rgba(255,246,180,.9),transparent 70%),radial-gradient(60px 45px at 22% 30%,rgba(255,220,110,.7),transparent 70%),linear-gradient(180deg,#ffe27a 0%,#ffb52e 42%,#fff6da 68%,#ffffff 100%)'
      },
      {
        icon: 'mehendi',
        when: 'Sat · 27 Feb · 12:00 Noon',
        name: 'Mehendi',
        where: 'The Courtyard, Raj Vilas Palace',
        dressLabel: 'Dress Code',
        dressValue: 'Wear green',
        swatch: '#57a75a',
        gradient: 'radial-gradient(85px 65px at 28% 16%,rgba(255,255,255,.65),transparent 70%),radial-gradient(70px 55px at 74% 24%,rgba(190,240,190,.7),transparent 70%),linear-gradient(180deg,#d3f0cd 0%,#8fd694 42%,#f6fdf3 68%,#ffffff 100%)'
      },
      {
        icon: 'sangeet',
        when: 'Sat · 27 Feb · 7:30 PM',
        name: 'Sangeet',
        where: 'Darbar Hall, Raj Vilas Palace',
        dressLabel: 'Dress Code',
        dressValue: 'Indo-western · purple & pink',
        swatch: 'linear-gradient(135deg,#9333ea,#ec4899)',
        gradient: 'radial-gradient(80px 60px at 26% 16%,rgba(255,255,255,.55),transparent 70%),radial-gradient(70px 55px at 76% 28%,rgba(255,150,210,.6),transparent 70%),linear-gradient(180deg,#e3b3ff 0%,#a855f7 38%,#fdf2fb 68%,#ffffff 100%)'
      },
      {
        icon: 'ghat',
        when: 'Sun · 28 Feb · 9:00 AM',
        name: 'Ghat Sthapana',
        where: 'Mandir Courtyard, Raj Vilas Palace',
        dressLabel: 'Dress Code',
        dressValue: 'Orange & saffron',
        swatch: '#ff7b39',
        gradient: 'radial-gradient(85px 65px at 30% 15%,rgba(255,230,160,.85),transparent 70%),radial-gradient(65px 50px at 72% 26%,rgba(255,170,90,.7),transparent 70%),linear-gradient(180deg,#ffc48f 0%,#ff8a3d 42%,#fff3e8 68%,#ffffff 100%)'
      },
      {
        icon: 'baraat',
        when: 'Sun · 28 Feb · 7:00 PM',
        name: 'Baraat & Pheras',
        where: 'Raj Vilas Palace · Pheras 10:30 PM',
        dressLabel: 'Dress Code',
        dressValue: 'Festive red & gold',
        swatch: 'linear-gradient(135deg,#c2185b 50%,#e8c87a 50%)',
        gradient: 'radial-gradient(85px 65px at 50% 10%,rgba(255,200,120,.65),transparent 70%),radial-gradient(65px 50px at 20% 28%,rgba(255,120,150,.55),transparent 70%),linear-gradient(180deg,#c2185b 0%,#7c1230 44%,#fff5f6 70%,#ffffff 100%)'
      }
    ],
    story: [
      { src: 'assets/story-two-rings.jpg', caption: 'Two rings, one promise' },
      { src: 'assets/story-by-the-sea.jpg', caption: 'By the sea' },
      { src: 'assets/story-racing.jpg', caption: 'Racing up together' },
      { src: 'assets/story-reaching.jpg', caption: 'Reaching for you' },
      { src: 'assets/story-quiet-corner.jpg', caption: 'Our quiet corner' }
    ],
    rsvp: {
      deadlineLabel: 'Please respond by 20 February 2027',
      whatsappNumber: '',
      storeServerSide: true
    },
    settings: {
      autoplayMusic: true,
      show: {
        festivities: true,
        story: true,
        reception: true,
        venue: true,
        rsvp: true
      },
      theme: {
        burgundy: '#800F35',
        gold: '#C9A45C',
        blush: '#F5C6D2',
        ivory: '#FFF9F5'
      }
    }
  };
});
