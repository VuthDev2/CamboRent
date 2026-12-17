/**
 * Bilingual Vehicle Rental Agreement Generator (Cambodia Legal Standards)
 *
 * Generates an official, print-ready, legally structured contract in both
 * Khmer (ភាសាខ្មែរ) and English.
 */

const { USD_TO_KHR_RATE, formatKhr } = require('./telegramService');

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

function generateAgreementHtml({ booking, vehicle, user, store }) {
  const contractNumber = `CR-AGR-${booking._id.toString().slice(-8).toUpperCase()}`;
  const contractDate = formatDate(booking.createdAt || new Date());
  const startDate = formatDate(booking.startDate);
  const endDate = formatDate(booking.endDate);

  const priceUsd = Number(booking.totalPrice || 0).toFixed(2);
  const priceKhr = formatKhr(booking.totalPrice || 0);

  const depositUsd = Number(vehicle?.securityDeposit || booking.depositAmount || 0).toFixed(2);
  const depositKhr = formatKhr(vehicle?.securityDeposit || booking.depositAmount || 0);

  const storeName = store?.name || 'Cambo Rent Co., Ltd.';
  const storePhone = store?.contactInfo?.phone || '+855 12 345 678';
  const storeAddress = store?.location?.address || 'Street 214, Sangkat Boeung Raing, Khan Daun Penh, Phnom Penh, Cambodia';

  const customerName = user?.name || 'Customer';
  const customerEmail = user?.email || 'N/A';
  const customerPhone = user?.phone || 'N/A';
  const customerId = user?.idStatus === 'verified' ? `VERIFIED (${user.idType || 'Passport/National ID'})` : 'PENDING AT PICKUP';

  const vehicleName = `${vehicle?.brand || ''} ${vehicle?.model || vehicle?.name || 'Vehicle'} (${vehicle?.year || ''})`;
  const vehicleType = vehicle?.type || 'Car';
  const vehiclePlate = vehicle?.licensePlate || 'Available at Handover';
  const gpsStatus = vehicle?.hasGpsTracking ? 'ACTIVE 24/7 (ភ្ជាប់ប្រព័ន្ធ GPS រួចរាល់)' : 'STANDARD';

  return `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="UTF-8">
  <title>Rental Agreement - ${contractNumber}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Battambang:wght@400;700;900&family=Inter:wght@400;600;700;800&display=swap');

    @page {
      size: A4;
      margin: 15mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Inter', 'Battambang', sans-serif;
      font-size: 11pt;
      line-height: 1.5;
      color: #1e293b;
      background: #f8fafc;
      padding: 24px;
    }

    .contract-container {
      max-width: 850px;
      margin: 0 auto;
      background: #ffffff;
      padding: 40px;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
    }

    .no-print-bar {
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #0f172a;
      color: #fff;
      padding: 12px 20px;
      border-radius: 8px;
    }

    .btn-print {
      background: #2563eb;
      color: #fff;
      border: none;
      padding: 8px 18px;
      font-weight: 700;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
    }

    .btn-print:hover {
      background: #1d4ed8;
    }

    .header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .logo-title h1 {
      font-size: 20pt;
      font-weight: 900;
      color: #0f172a;
      letter-spacing: -0.5px;
    }

    .logo-title h2 {
      font-size: 14pt;
      font-weight: 700;
      color: #15803d;
      margin-top: 4px;
      font-family: 'Battambang', sans-serif;
    }

    .contract-meta {
      text-align: right;
      font-size: 9pt;
      color: #64748b;
    }

    .contract-meta strong {
      color: #0f172a;
      font-size: 10pt;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 20px;
    }

    .party-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px;
    }

    .party-title {
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 6px;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
    }

    .party-info p {
      font-size: 9.5pt;
      margin-bottom: 4px;
      color: #334155;
    }

    .party-info strong {
      color: #0f172a;
    }

    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
      font-size: 9.5pt;
    }

    .details-table th, .details-table td {
      border: 1px solid #e2e8f0;
      padding: 8px 12px;
      text-align: left;
    }

    .details-table th {
      background: #f1f5f9;
      font-weight: 700;
      color: #0f172a;
    }

    .clause-box {
      margin-bottom: 18px;
    }

    .clause-title {
      font-size: 10pt;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 4px;
    }

    .clause-content {
      font-size: 8.5pt;
      color: #475569;
      line-height: 1.6;
      margin-bottom: 6px;
    }

    .warning-clause {
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-left: 4px solid #ef4444;
      padding: 10px 14px;
      border-radius: 6px;
      margin-bottom: 18px;
    }

    .warning-clause .clause-title {
      color: #b91c1c;
    }

    .warning-clause .clause-content {
      color: #7f1d1d;
    }

    .signatures {
      margin-top: 36px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      page-break-inside: avoid;
    }

    .sig-block {
      border-top: 1px dashed #94a3b8;
      padding-top: 10px;
      text-align: center;
    }

    .sig-role {
      font-weight: 800;
      font-size: 10pt;
      color: #0f172a;
    }

    .sig-name {
      font-size: 9pt;
      color: #64748b;
      margin-top: 50px;
    }

    .thumbprint-box {
      display: inline-block;
      width: 60px;
      height: 70px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      margin: 8px auto 0;
      font-size: 7pt;
      color: #94a3b8;
      line-height: 70px;
    }

    @media print {
      body {
        background: #fff;
        padding: 0;
      }
      .no-print-bar {
        display: none !important;
      }
      .contract-container {
        border: none;
        box-shadow: none;
        padding: 0;
        max-width: 100%;
      }
    }
  </style>
</head>
<body>

  <div class="contract-container">
    <div class="no-print-bar">
      <div>
        <strong>Cambo Rent Official Bilingual Agreement</strong> (កិច្ចសន្យាជួលយានយន្តផ្លូវការ)
      </div>
      <button class="btn-print" onclick="window.print()">🖨️ Print Agreement / Save as PDF</button>
    </div>

    <!-- Header -->
    <div class="header">
      <div class="logo-title">
        <h1>CAMBO RENT</h1>
        <h2>កិច្ចសន្យាជួលយានយន្ត / VEHICLE RENTAL AGREEMENT</h2>
      </div>
      <div class="contract-meta">
        <p>Contract No: <strong>${contractNumber}</strong></p>
        <p>Date: <strong>${contractDate}</strong></p>
        <p>Jurisdiction: <strong>Kingdom of Cambodia</strong></p>
      </div>
    </div>

    <!-- Parties Grid -->
    <div class="grid-2">
      <!-- Lessor (Store/Owner) -->
      <div class="party-box">
        <div class="party-title">
          <span>PARTY A: HOST / LESSOR</span>
          <span>(ភាគី “ក” ម្ចាស់យានយន្ត)</span>
        </div>
        <div class="party-info">
          <p><strong>Name / Business:</strong> ${storeName}</p>
          <p><strong>Phone:</strong> ${storePhone}</p>
          <p><strong>Address:</strong> ${storeAddress}</p>
        </div>
      </div>

      <!-- Lessee (Customer) -->
      <div class="party-box">
        <div class="party-title">
          <span>PARTY B: RENTER / LESSEE</span>
          <span>(ភាគី “ខ” អ្នកជួល)</span>
        </div>
        <div class="party-info">
          <p><strong>Full Name:</strong> ${customerName}</p>
          <p><strong>Contact Phone:</strong> ${customerPhone}</p>
          <p><strong>Email:</strong> ${customerEmail}</p>
          <p><strong>ID / Passport Status:</strong> ${customerId}</p>
        </div>
      </div>
    </div>

    <!-- Vehicle & Rental Particulars Table -->
    <table class="details-table">
      <thead>
        <tr>
          <th colspan="2">Vehicle Particulars (ព័ត៌មានលម្អិតអំពីយានយន្ត)</th>
          <th colspan="2">Rental Terms & Pricing (លក្ខខណ្ឌជួល និងតម្លៃ)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Vehicle:</strong></td>
          <td>${vehicleName} (${vehicleType})</td>
          <td><strong>Rental Period:</strong></td>
          <td>${startDate} to ${endDate} (${booking.rentalType})</td>
        </tr>
        <tr>
          <td><strong>Plate Number:</strong></td>
          <td><code>${vehiclePlate}</code></td>
          <td><strong>Total Price:</strong></td>
          <td><strong>$${priceUsd} USD</strong> (≈ ${priceKhr})</td>
        </tr>
        <tr>
          <td><strong>Anti-Theft GPS:</strong></td>
          <td><span style="color: #15803d; font-weight: bold;">${gpsStatus}</span></td>
          <td><strong>Security Deposit:</strong></td>
          <td>$${depositUsd} USD (${booking.depositMethod || 'Cash at Handover'})</td>
        </tr>
        <tr>
          <td><strong>Delivery Option:</strong></td>
          <td>${booking.deliveryType}</td>
          <td><strong>Payment Status:</strong></td>
          <td><span style="color: ${booking.paymentStatus === 'paid' ? '#15803d' : '#d97706'}; font-weight: bold;">${booking.paymentStatus.toUpperCase()}</span> via ${booking.paymentMethod}</td>
        </tr>
      </tbody>
    </table>

    <!-- Legal Terms & Clauses -->
    <div class="warning-clause">
      <div class="clause-title">
        1. STRICT PROHIBITION ON PAWN & CROSS-BORDER TRANSPORT (ការហាមឃាត់ដាច់ខាតការយកទៅបញ្ចាំ និងឆ្លងដែន)
      </div>
      <div class="clause-content">
        <strong>English:</strong> The Lessee strictly covenants that this vehicle is for authorized personal transport only within the sovereign territory of the Kingdom of Cambodia. Any attempt to pledge, pawn, dismantle, alter, sub-rent, or transport the vehicle across national border checkpoints (including Poipet, Bavet, Cham Yeam, etc.) shall be deemed a criminal act of Breach of Trust (រំលោភលើសេចក្តីទុកចិត្ត) under Articles 391 & 392 of the Cambodian Penal Code and shall be immediately reported to the National Police and Royal Gendarmerie for criminal prosecution and vehicle recovery.
        <br>
        <strong>ភាសាខ្មែរ:</strong> អ្នកជួលត្រូវប្រើប្រាស់យានយន្តនេះសម្រាប់តែការធ្វើដំណើរស្របច្បាប់នៅក្នុងព្រះរាជាណាចក្រកម្ពុជាប៉ុណ្ណោះ។ ការយកយានយន្តទៅបញ្ចាំ ប្លន់ ផ្ទេរ បំបែកគ្រឿងបន្លាស់ ឬបើកឆ្លងដែនអន្តរជាតិ (ប៉ោយប៉ែត បាវិត ចាំយាម ។ល។) គឺជាបទល្មើសព្រហ្មទណ្ឌ “រំលោភលើសេចក្តីទុកចិត្ត” តាមមាត្រា ៣៩១ និង ៣៩២ នៃក្រមព្រហ្មទណ្ឌកម្ពុជា ដែលត្រូវប្រឈមនឹងការចាប់ខ្លួន និងចាត់វិធានការច្បាប់ជាបន្ទាន់។
      </div>
    </div>

    <div class="clause-box">
      <div class="clause-title">
        2. ACCIDENTS, INSURANCE & TRAFFIC LAW (ការទទួលខុសត្រូវគ្រោះថ្នាក់ និងច្បាប់ចរាចរណ៍)
      </div>
      <div class="clause-content">
        The Lessee must operate the vehicle strictly adhering to Cambodian Traffic Laws, possessing a valid Driver's License or International Driving Permit where required by Law. In the event of an accident, theft, or police impound, the Lessee must inform Party A immediately and obtain a local Police Report. The Lessee is liable for any civil damages or third-party claims resulting from reckless driving or driving under the influence of alcohol/narcotics.
      </div>
    </div>

    <div class="clause-box">
      <div class="clause-title">
        3. FUEL LEVEL & RETURN CONDITION (កម្រិតប្រេងឥន្ធនៈ និងការប្រគល់យានយន្ត)
      </div>
      <div class="clause-content">
        The vehicle must be returned to Party A at the designated return time in the same mechanical, cosmetic, and fuel-level condition as inspected upon handover. Unreasonable delays past 2 hours without prior extension will be charged at standard daily rates plus a penalty fee.
      </div>
    </div>

    <div class="clause-box">
      <div class="clause-title">
        4. SECURITY DEPOSIT REFUND (ការប្រគល់ប្រាក់កក់ធានាវិញ)
      </div>
      <div class="clause-content">
        The security deposit (or deposited physical passport) shall be returned to Party B in full immediately upon vehicle return, provided no new damages, unreturned accessories (helmets, keys, papers), or unpaid traffic violation citations exist.
      </div>
    </div>

    <!-- Signatures -->
    <div class="signatures">
      <div class="sig-block">
        <p class="sig-role">PARTY A: HOST / LESSOR (ម្ចាស់យានយន្ត)</p>
        <div class="thumbprint-box">STAMP</div>
        <p class="sig-name">Authorized Signature & Stamp<br><strong>${storeName}</strong></p>
      </div>

      <div class="sig-block">
        <p class="sig-role">PARTY B: RENTER / LESSEE (អ្នកជួល)</p>
        <div class="thumbprint-box">THUMB</div>
        <p class="sig-name">Lessee Signature / Thumbprint<br><strong>${customerName}</strong></p>
      </div>
    </div>

  </div>

</body>
</html>`;
}

module.exports = { generateAgreementHtml };
