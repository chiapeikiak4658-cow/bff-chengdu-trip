(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  BFF.MEMBERS = ['Pei Kiak', 'Chun Lei', 'Suki'];

  BFF.MEMBER_AVATARS = {
    'Pei Kiak': { initial: 'P', cls: 'avatar-p' },
    'Chun Lei': { initial: 'C', cls: 'avatar-c' },
    'Suki': { initial: 'S', cls: 'avatar-s' }
  };

  BFF.TRIP_DAYS = [
    { key: '2027-09-22', short: '9/22', label: 'DAY 1 · 9月22日 (周三)' },
    { key: '2027-09-23', short: '9/23', label: 'DAY 2 · 9月23日 (周四)' },
    { key: '2027-09-24', short: '9/24', label: 'DAY 3 · 9月24日 (周五)' },
    { key: '2027-09-25', short: '9/25', label: 'DAY 4 · 9月25日 (周六)' },
    { key: '2027-09-26', short: '9/26', label: 'DAY 5 · 9月26日 (周日)' }
  ];

  // Target departure: 2027-09-22 00:00:00 Singapore Time (GMT+8)
  BFF.DEPARTURE_ISO_SGT = '2027-09-22T00:00:00+08:00';

  BFF.CATEGORIES = [
    'Food',
    'Transport',
    'Hotel',
    'Flight',
    'Attraction',
    'Shopping',
    'Others'
  ];

  BFF.CATEGORY_LABELS = {
    Food: '餐饮 Food',
    Transport: '交通 Transport',
    Hotel: '住宿 Hotel',
    Flight: '机票 Flight',
    Attraction: '景点 Attraction',
    Shopping: '购物 Shopping',
    Others: '其他 Others'
  };

  BFF.DEFAULT_CHECKLIST = [
    { id: 'chk-passport', text: 'Passport', done: false },
    { id: 'chk-flight', text: 'Flight Ticket', done: false },
    { id: 'chk-hotel', text: 'Hotel Booking', done: false },
    { id: 'chk-insurance', text: 'Travel Insurance', done: false },
    { id: 'chk-powerbank', text: 'Power Bank', done: false },
    { id: 'chk-esim', text: 'eSIM', done: false }
  ];

  BFF.createInitialState = function () {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      exchangeRate: 5.5, // 示例汇率：1 SGD = 5.50 CNY（用户可随时修改）
      flights: {
        outbound: {
          direction: '去程',
          date: '2027/09/22',
          flightNumber: 'SQ842',
          departureAirport: '',
          arrivalAirport: '',
          departureTime: '',
          arrivalTime: '',
          terminal: '',
          notes: ''
        },
        inbound: {
          direction: '回程',
          date: '2027/09/26',
          flightNumber: 'SQ843',
          departureAirport: '',
          arrivalAirport: '',
          departureTime: '',
          arrivalTime: '',
          terminal: '',
          notes: ''
        }
      },
      // 不预先保存虚构行程
      itinerary: {
        '2027-09-22': [],
        '2027-09-23': [],
        '2027-09-24': [],
        '2027-09-25': [],
        '2027-09-26': []
      },
      expenses: [],
      // 已结清记录：{ id, from, to, amountSgdCents, settledAt, settledBy }
      settledTransfers: [],
      // 不预先填写虚构酒店预订
      hotels: [],
      checklist: BFF.DEFAULT_CHECKLIST.map(function (item) {
        return { id: item.id, text: item.text, done: item.done };
      }),
      history: []
    };
  };
})(window);
