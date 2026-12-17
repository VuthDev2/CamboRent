/**
 * Telegram Notification Service for Cambo Rent (Cambodia Market)
 *
 * Sends real-time booking alerts, payment confirmations, and KYC requests
 * to the store owner or admin Telegram channel/group.
 *
 * Environment variables:
 * - TELEGRAM_BOT_TOKEN: Bot token obtained from @BotFather
 * - TELEGRAM_CHAT_ID: Group or Channel ID where alerts should be broadcast
 */

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();

// Standard Cambodian Riel exchange rate (1 USD ≈ 4,100 KHR)
const USD_TO_KHR_RATE = 4100;

const formatKhr = (usd) => {
  const khr = Math.round((Number(usd) || 0) * USD_TO_KHR_RATE);
  return `${khr.toLocaleString('en-US')} ៛`;
};

const formatDate = (date) => {
  if (!date) return '-';
  try {
    return new Date(date).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return String(date);
  }
};

/**
 * Send an arbitrary formatted message to Telegram
 */
async function sendMessage(text, customChatId = null) {
  const targetChatId = customChatId || CHAT_ID;
  if (!BOT_TOKEN || !targetChatId) {
    console.log(`\n💬 [Telegram Simulated Alert]\n${text.replace(/<[^>]*>/g, '')}\n`);
    return { success: true, simulated: true };
  }

  try {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: targetChatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      }),
      signal: AbortSignal.timeout(6000)
    });

    const data = await response.json();
    if (!data.ok) {
      console.warn('Telegram API Error:', data.description);
      return { success: false, error: data.description };
    }
    return { success: true, data };
  } catch (err) {
    console.warn('Telegram send failed:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Alert for newly placed booking
 */
async function notifyNewBooking({ booking, vehicle, user, store }) {
  const shortId = booking._id.toString().slice(-6).toUpperCase();
  const khr = formatKhr(booking.totalPrice);
  const start = formatDate(booking.startDate);
  const end = formatDate(booking.endDate);

  let deliveryInfo = '🏪 Store Pickup';
  if (booking.deliveryType === 'hotel_delivery') {
    deliveryInfo = `🏨 Hotel: ${booking.deliveryDetails?.hotelName || 'Specified on call'} (Room ${booking.deliveryDetails?.roomNumber || '-'})`;
  } else if (booking.deliveryType === 'airport_pickup') {
    deliveryInfo = `✈️ Airport: Flight ${booking.deliveryDetails?.flightNumber || 'N/A'}`;
  }

  const depositStr = (vehicle?.securityDeposit || booking.depositAmount)
    ? `$${vehicle?.securityDeposit || booking.depositAmount} (${booking.depositMethod || 'Cash at pickup'})`
    : 'None';

  const text = `
🚨 <b>NEW CAMBO RENT BOOKING (#${shortId})</b>
━━━━━━━━━━━━━━━━━━━━━━
🚗 <b>Vehicle:</b> ${vehicle?.brand || ''} ${vehicle?.model || vehicle?.name || 'Vehicle'} (${vehicle?.type || 'Car'})
${vehicle?.licensePlate ? `🔢 <b>Plate:</b> <code>${vehicle.licensePlate}</code>\n` : ''}👤 <b>Customer:</b> ${user?.name || 'Customer'}
📞 <b>Phone:</b> ${user?.phone ? `<a href="tel:${user.phone}">${user.phone}</a>` : 'Not provided'}
📧 <b>Email:</b> ${user?.email || 'N/A'}
🗓 <b>Period:</b> ${start} ➔ ${end} (${booking.rentalType})
💵 <b>Total:</b> <b>$${booking.totalPrice}</b> (≈ ${khr})
🛡 <b>Security Deposit:</b> ${depositStr}
📍 <b>Delivery:</b> ${deliveryInfo}
💳 <b>Payment:</b> ${booking.paymentMethod} (${booking.paymentStatus})
${booking.notes ? `📝 <b>Notes:</b> <i>${booking.notes}</i>\n` : ''}━━━━━━━━━━━━━━━━━━━━━━
⚡ <i>Please log in to Cambo Rent Dashboard to verify documents and confirm pickup.</i>
  `.trim();

  // Alert central admin chat
  await sendMessage(text);

  // If store has a custom Telegram chat, notify the store directly too
  if (store?.contactInfo?.telegramChatId) {
    await sendMessage(text, store.contactInfo.telegramChatId);
  }
}

/**
 * Alert when payment is confirmed (via ABA KHQR, PayWay Card, or Stripe)
 */
async function notifyPaymentSuccess({ payment, booking, vehicle, user }) {
  const shortId = booking?._id ? booking._id.toString().slice(-6).toUpperCase() : 'N/A';
  const khr = formatKhr(payment.amount);

  const text = `
✅ <b>PAYMENT CONFIRMED — CAMBO RENT</b>
━━━━━━━━━━━━━━━━━━━━━━
💰 <b>Amount:</b> <b>$${payment.amount}</b> (≈ ${khr})
💳 <b>Method:</b> ${payment.method} (${payment.paymentType || 'full'})
🧾 <b>Transaction ID:</b> <code>${payment.transactionId || 'N/A'}</code>
🚗 <b>Vehicle:</b> ${vehicle?.brand || ''} ${vehicle?.model || vehicle?.name || 'Vehicle'}
📌 <b>Booking:</b> #${shortId}
👤 <b>Customer:</b> ${user?.name || 'Customer'}
📞 <b>Phone:</b> ${user?.phone || 'N/A'}
━━━━━━━━━━━━━━━━━━━━━━
🎉 <i>Payment verified & booking balance updated.</i>
  `.trim();

  await sendMessage(text);
}

/**
 * Alert when customer uploads ID/Passport for KYC verification
 */
async function notifyKycSubmitted({ user, idType }) {
  const typeLabel = {
    national_id: 'Cambodian National ID Card (អត្តសញ្ញាណប័ណ្ណ)',
    passport: 'International Passport (លិខិតឆ្លងដែន)',
    driving_license: "Driver's License (ប័ណ្ណបើកបរ)"
  }[idType] || idType || 'ID Document';

  const text = `
🪪 <b>NEW KYC VERIFICATION REQUEST</b>
━━━━━━━━━━━━━━━━━━━━━━
👤 <b>User:</b> ${user.name}
📧 <b>Email:</b> ${user.email}
📞 <b>Phone:</b> ${user.phone || 'N/A'}
📄 <b>Document:</b> ${typeLabel}
🕒 <b>Submitted At:</b> ${new Date().toLocaleString('en-GB')}
━━━━━━━━━━━━━━━━━━━━━━
⚠️ <i>Action Required: Please visit the Admin Panel → Users to review and approve/reject before vehicle handover.</i>
  `.trim();

  await sendMessage(text);
}

/**
 * Alert when vehicle damage inspection is logged
 */
async function notifyInspectionCompleted({ booking, vehicle, type, inspection, inspectorName }) {
  const shortId = booking?._id ? booking._id.toString().slice(-6).toUpperCase() : 'N/A';
  const label = type === 'handover' ? '🔑 HANDOVER CHECKLIST (PRE-RENTAL)' : '🏁 RETURN CHECKLIST (POST-RENTAL)';

  const text = `
📋 <b>${label}</b>
━━━━━━━━━━━━━━━━━━━━━━
📌 <b>Booking:</b> #${shortId}
🚗 <b>Vehicle:</b> ${vehicle?.brand || ''} ${vehicle?.model || vehicle?.name || 'Vehicle'}
👨‍🔧 <b>Inspector:</b> ${inspectorName || 'Staff'}
⏱ <b>Odometer:</b> ${inspection.odometer || 0} km
⛽ <b>Fuel Level:</b> ${inspection.fuelLevel || 'Full'}
${type === 'return' ? `⚠️ <b>Damages Found:</b> ${inspection.damagesFound ? `YES ($${inspection.repairCost || 0} claimed)` : 'None (All clean)'}\n` : ''}${inspection.notes ? `📝 <b>Notes:</b> <i>${inspection.notes}</i>\n` : ''}━━━━━━━━━━━━━━━━━━━━━━
  `.trim();

  await sendMessage(text);
}

module.exports = {
  sendMessage,
  notifyNewBooking,
  notifyPaymentSuccess,
  notifyKycSubmitted,
  notifyInspectionCompleted,
  USD_TO_KHR_RATE,
  formatKhr
};
