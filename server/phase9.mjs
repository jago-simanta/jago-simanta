// JAGO SIMANTA — Phase 9 backend: POS/shop ledger, delivery, home services,
// freelance gigs, school management, MCQ exams (server-timed), tournaments,
// board games (full legal chess + simplified ludo, both vs computer or a
// friend), watch party, invitations/RSVP, certificates, health (medicine
// reminders + BD EPI schedule), private document vault, agri advice, market
// series/gold (staff manual entry only — never invented), driving quiz,
// private family tree, village directory. Privacy: POS, vault, family and
// school detail are owner-only with NO staff bypass. Honest labels: seeded
// guides/quiz are original general guidance, gold is manual entry, ludo is
// simplified, freelance payment is config-required.
import crypto from 'node:crypto';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toEnDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const addDays = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * 86400_000).toISOString().slice(0, 10);
};
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
const round2 = (n) => Math.round(n * 100) / 100;
const parseJson = (v, fb) => { try { const x = JSON.parse(v || ''); return x ?? fb; } catch { return fb; } };
const code = (prefix, len = 8) => prefix + crypto.randomBytes(len).toString('hex').slice(0, len).toUpperCase();

// Bangladesh EPI schedule (general): birth BCG+OPV0; 6/10/14 weeks
// Pentavalent+OPV+PCV (+IPV at 14w); MR at 9 and 15 months (~270/450 days).
const EPI_SCHEDULE = [
  { name: 'BCG', age_label: 'জন্মের সময়', days: 0 },
  { name: 'OPV-0', age_label: 'জন্মের সময়', days: 0 },
  { name: 'Pentavalent-1', age_label: '৬ সপ্তাহ', days: 42 },
  { name: 'OPV-1', age_label: '৬ সপ্তাহ', days: 42 },
  { name: 'PCV-1', age_label: '৬ সপ্তাহ', days: 42 },
  { name: 'Pentavalent-2', age_label: '১০ সপ্তাহ', days: 70 },
  { name: 'OPV-2', age_label: '১০ সপ্তাহ', days: 70 },
  { name: 'PCV-2', age_label: '১০ সপ্তাহ', days: 70 },
  { name: 'Pentavalent-3', age_label: '১৪ সপ্তাহ', days: 98 },
  { name: 'OPV-3', age_label: '১৪ সপ্তাহ', days: 98 },
  { name: 'PCV-3', age_label: '১৪ সপ্তাহ', days: 98 },
  { name: 'IPV', age_label: '১৪ সপ্তাহ', days: 98 },
  { name: 'MR-1', age_label: '৯ মাস', days: 270 },
  { name: 'MR-2', age_label: '১৫ মাস', days: 450 },
];
const EPI_NOTE = 'সাধারণ EPI সময়সূচি, নিকটস্থ কেন্দ্রে যাচাই করুন';

// Original general guidance (own writing, labelled) — not a substitute for
// the local agriculture/fisheries office.
const AGRI_GUIDES = [
  { id: 'g1', cat: 'ধান', title: 'ধান বীজতলা তৈরি',
    body: 'ভালো বীজ বেছে লবণপানিতে ভাসমান বীজ ফেলে দিন। বীজতলা উঁচু ও সমতল রাখুন, পানি যেন জমে না থাকে। চারা ২৫–৩০ দিন বয়সে রোপণ করলে কুশি ভালো হয়।' },
  { id: 'g2', cat: 'ধান', title: 'ধানে সার দেওয়ার সাধারণ নিয়ম',
    body: 'মাটি পরীক্ষা করে সার দিন। ইউরিয়া একবারে না দিয়ে ৩ কিস্তিতে দিন — রোপণের ১০–১৫ দিন, কুশি গজানোর সময় ও থোড় আসার আগে। গুটি ইউরিয়া ব্যবহারে অপচয় কমে।' },
  { id: 'g3', cat: 'ধান', title: 'পোকা দমনে IPM (সমন্বিত ব্যবস্থাপনা)',
    body: 'ক্ষেতে উপকারী পোকা (মাকড়সা, ফড়িং) থাকলে অকারণে কীটনাশক দেবেন না। আলোক ফাঁদ ও ডালপালা পুঁতে পাখি বসার ব্যবস্থা করুন। আক্রমণ বেশি হলে কৃষি অফিসের পরামর্শে অনুমোদিত কীটনাশক মাত্রামতো দিন।' },
  { id: 'g4', cat: 'সবজি', title: 'সবজি চাষে মালচিং ও সেচ',
    body: 'খড় বা পলিথিন মালচিংয়ে আগাছা কমে ও মাটির আর্দ্রতা থাকে। সকালে সেচ দিন, পাতা ভেজানো এড়িয়ে গোড়ায় পানি দিন যাতে ছত্রাক রোগ কম হয়।' },
  { id: 'g5', cat: 'মাটি', title: 'মাটি পরীক্ষা কেন জরুরি',
    body: 'মাটি পরীক্ষায় কোন সার কতটুকু লাগবে জানা যায় — খরচ কমে, ফলন বাড়ে। উপজেলা কৃষি অফিস বা মৃত্তিকা সম্পদ ইনস্টিটিউটে নমুনা পাঠানো যায়।' },
  { id: 'g6', cat: 'মাছ', title: 'পুকুর প্রস্তুতি ও চুন প্রয়োগ',
    body: 'মাছ ছাড়ার আগে পুকুর শুকিয়ে বা জাল টেনে রাক্ষুসে মাছ সরান। শতকে সাধারণত ১ কেজি চুন প্রয়োগে পানির মান ভালো থাকে; মাটি ও পানির অবস্থা অনুযায়ী পরিমাণ বদলাতে পারে — মৎস্য অফিসে যাচাই করুন।' },
  { id: 'g7', cat: 'মাছ', title: 'মাছের খাবার ও পানির মান',
    body: 'মাছের মোট ওজনের ৩–৫% হারে খাবার দিন, সকাল-বিকাল ভাগ করে। পানি সবুজাভ থাকলে ভালো; মাছ ভোরে পানির ওপরে খাবি খেলে অক্সিজেন কম — খাবার কমিয়ে পানি নাড়াচাড়া করুন।' },
  { id: 'g8', cat: 'সেচ', title: 'সেচে পানি সাশ্রয়',
    body: 'ধানে জমিতে সবসময় পানি না রেখে ভিজানো-শুকানো (AWD) পদ্ধতিতে সেচ খরচ কমে। নালা পরিষ্কার রাখুন ও ফাটল মেরামত করুন যাতে পানি অপচয় না হয়।' },
];
const AGRI_DISCLAIMER = 'এগুলো সাধারণ নির্দেশনা — আপনার জমি/পুকুরের অবস্থা অনুযায়ী নিকটস্থ কৃষি বা মৎস্য অফিসের পরামর্শ নিন';

// Original Bengali driving-licence practice quiz (general road-safety
// knowledge; answers stay on the server until submission).
const DRIVING_QUESTIONS = [
  { q: 'লাল ট্রাফিক বাতি জ্বললে কী করতে হবে?', options: ['গতি বাড়াতে হবে', 'থামতে হবে', 'হর্ন দিয়ে এগোতে হবে', 'ডানে ঘুরতে হবে'], answer: 1 },
  { q: 'গাড়ি চালানোর সময় সিটবেল্ট বাঁধা কেন জরুরি?', options: ['দেখতে ভালো লাগে', 'দুর্ঘটনায় আঘাত কমায়', 'গাড়ি দ্রুত চলে', 'জ্বালানি বাঁচে'], answer: 1 },
  { q: 'মোটরসাইকেল চালানোর সময় কী পরা বাধ্যতামূলক?', options: ['টুপি', 'সানগ্লাস', 'হেলমেট', 'গ্লাভস'], answer: 2 },
  { q: 'জেব্রা ক্রসিংয়ে পথচারী পার হলে চালকের করণীয় কী?', options: ['হর্ন দিয়ে এগিয়ে যাওয়া', 'থেমে পার হতে দেওয়া', 'গতি বাড়ানো', 'পাশ কাটিয়ে যাওয়া'], answer: 1 },
  { q: 'ওভারটেক করা উচিত কোন দিক দিয়ে?', options: ['বাম দিক দিয়ে', 'ডান দিক দিয়ে', 'যেকোনো দিক দিয়ে', 'ফুটপাত দিয়ে'], answer: 1 },
  { q: 'গাড়ি চালানোর সময় মোবাইল ফোনে কথা বলা—', options: ['নিরাপদ', 'বিপজ্জনক ও নিষিদ্ধ', 'শুধু রাতে করা যায়', 'শুধু হাইওয়েতে করা যায়'], answer: 1 },
  { q: 'স্কুলের সামনে দিয়ে যাওয়ার সময় কী করা উচিত?', options: ['গতি কমিয়ে সাবধানে যাওয়া', 'জোরে হর্ন দেওয়া', 'গতি বাড়ানো', 'ওভারটেক করা'], answer: 0 },
  { q: 'হাসপাতালের সামনে অকারণে হর্ন বাজানো—', options: ['উচিত', 'উচিত নয়', 'শুধু রাতে উচিত', 'শুধু দিনে উচিত'], answer: 1 },
  { q: 'অ্যাম্বুলেন্স সাইরেন বাজিয়ে এলে কী করতে হবে?', options: ['সামনে দাঁড়িয়ে থাকা', 'রাস্তা ছেড়ে দিয়ে যেতে দেওয়া', 'পেছনে পেছনে যাওয়া', 'গতি বাড়ানো'], answer: 1 },
  { q: 'বৃষ্টিতে রাস্তা পিচ্ছিল হলে কী করা উচিত?', options: ['গতি বাড়ানো', 'গতি কমিয়ে সামনের গাড়ি থেকে দূরত্ব বাড়ানো', 'হঠাৎ ব্রেক করা', 'হেডলাইট বন্ধ রাখা'], answer: 1 },
  { q: 'অপেশাদার ড্রাইভিং লাইসেন্স পাওয়ার সর্বনিম্ন বয়স কত?', options: ['১৬ বছর', '১৮ বছর', '২১ বছর', '২৫ বছর'], answer: 1 },
  { q: 'গাড়ির কাগজপত্রের মধ্যে কোনটি থাকা জরুরি?', options: ['ফিটনেস সার্টিফিকেট ও ট্যাক্স টোকেন', 'দোকানের রসিদ', 'ছবি', 'কিছুই লাগে না'], answer: 0 },
];

// ================= chess engine (full legal moves) =================
// Board: 64 squares, index 0 = a8 ... 63 = h1. White pieces uppercase.
const CHESS_START = () => {
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board = new Array(64).fill('');
  back.forEach((p, f) => { board[f] = p; board[56 + f] = p.toUpperCase(); });
  for (let f = 0; f < 8; f++) { board[8 + f] = 'p'; board[48 + f] = 'P'; }
  return { board, turn: 'white', castling: { wK: true, wQ: true, bK: true, bQ: true },
    en_passant: null, halfmove: 0, fullmove: 1, history: [], check: false,
    result: '', winner: '',
    note: 'পূর্ণ নিয়ম: ক্যাসলিং, এন পাসাঁ ও প্রমোশনসহ সব বৈধ চাল যাচাই হয়; ড্র শুধু স্টেলমেট/৫০ চালের নিয়মে (পুনরাবৃত্তি ধরা হয় না)' };
};
const sqIdx = (sq) => {
  if (!/^[a-h][1-8]$/.test(sq || '')) return null;
  return (8 - Number(sq[1])) * 8 + (sq.charCodeAt(0) - 97);
};
const idxSq = (i) => 'abcdefgh'[i % 8] + String(8 - Math.floor(i / 8));
const isWhitePiece = (p) => p && p === p.toUpperCase();
function chessAttacked(board, idx, byWhite) {
  const r = Math.floor(idx / 8), f = idx % 8;
  const pawn = byWhite ? 'P' : 'p';
  const pr = byWhite ? r + 1 : r - 1; // attacking pawn sits one row behind
  for (const df of [-1, 1])
    if (pr >= 0 && pr < 8 && f + df >= 0 && f + df < 8 && board[pr * 8 + f + df] === pawn) return true;
  const knight = byWhite ? 'N' : 'n', king = byWhite ? 'K' : 'k';
  for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr = r + dr, nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && board[nr * 8 + nf] === knight) return true;
  }
  for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
    if (!dr && !df) continue;
    const nr = r + dr, nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && board[nr * 8 + nf] === king) return true;
  }
  const slide = (dirs, pieces) => {
    for (const [dr, df] of dirs) {
      let nr = r + dr, nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = board[nr * 8 + nf];
        if (p) { if (pieces.includes(p)) return true; break; }
        nr += dr; nf += df;
      }
    }
    return false;
  };
  const rookLike = byWhite ? ['R', 'Q'] : ['r', 'q'];
  const bishopLike = byWhite ? ['B', 'Q'] : ['b', 'q'];
  return slide([[-1,0],[1,0],[0,-1],[0,1]], rookLike)
    || slide([[-1,-1],[-1,1],[1,-1],[1,1]], bishopLike);
}
function chessPseudoMoves(st, color) {
  const board = st.board, white = color === 'white', moves = [];
  const own = (p) => p && isWhitePiece(p) === white;
  const foe = (p) => p && isWhitePiece(p) !== white;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!own(p)) continue;
    const r = Math.floor(i / 8), f = i % 8, kind = p.toLowerCase();
    const push = (to, extra = {}) => moves.push({ from: i, to, piece: p, ...extra });
    if (kind === 'p') {
      const dir = white ? -1 : 1, startRow = white ? 6 : 1, promoRow = white ? 0 : 7;
      const oneSq = i + dir * 8;
      if (oneSq >= 0 && oneSq < 64 && !board[oneSq]) {
        if (Math.floor(oneSq / 8) === promoRow)
          for (const pr of ['q', 'r', 'b', 'n']) push(oneSq, { promotion: pr });
        else push(oneSq);
        const twoSq = i + dir * 16;
        if (r === startRow && !board[twoSq]) push(twoSq, { double: true });
      }
      for (const df of [-1, 1]) {
        if (f + df < 0 || f + df > 7) continue;
        const to = i + dir * 8 + df;
        if (to < 0 || to > 63) continue;
        if (foe(board[to])) {
          if (Math.floor(to / 8) === promoRow)
            for (const pr of ['q', 'r', 'b', 'n']) push(to, { promotion: pr, capture: board[to] });
          else push(to, { capture: board[to] });
        } else if (st.en_passant === to) push(to, { capture: white ? 'p' : 'P', en_passant: true });
      }
    } else if (kind === 'n' || kind === 'k') {
      const deltas = kind === 'n'
        ? [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
        : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      for (const [dr, df] of deltas) {
        const nr = r + dr, nf = f + df;
        if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
        const to = nr * 8 + nf;
        if (!own(board[to])) push(to, board[to] ? { capture: board[to] } : {});
      }
      if (kind === 'k') { // castling: rights, empty squares, not through check
        const home = white ? 60 : 4;
        if (i === home && !chessAttacked(board, home, !white)) {
          const tryCastle = (right, rookSq, emptySqs, passSqs, to) => {
            if (!right || board[rookSq] !== (white ? 'R' : 'r')) return;
            if (emptySqs.some((s) => board[s])) return;
            if (passSqs.some((s) => chessAttacked(board, s, !white))) return;
            push(to, { castle: to > home ? 'K' : 'Q' });
          };
          if (white) {
            tryCastle(st.castling.wK, 63, [61, 62], [61, 62], 62);
            tryCastle(st.castling.wQ, 56, [57, 58, 59], [58, 59], 58);
          } else {
            tryCastle(st.castling.bK, 7, [5, 6], [5, 6], 6);
            tryCastle(st.castling.bQ, 0, [1, 2, 3], [2, 3], 2);
          }
        }
      }
    } else {
      const dirs = kind === 'r' ? [[-1,0],[1,0],[0,-1],[0,1]]
        : kind === 'b' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
        : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
      for (const [dr, df] of dirs) {
        let nr = r + dr, nf = f + df;
        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
          const to = nr * 8 + nf;
          if (own(board[to])) break;
          push(to, board[to] ? { capture: board[to] } : {});
          if (board[to]) break;
          nr += dr; nf += df;
        }
      }
    }
  }
  return moves;
}
function chessApply(st, mv) {
  const board = st.board.slice();
  const white = isWhitePiece(mv.piece);
  const castling = { ...st.castling };
  board[mv.from] = '';
  if (mv.en_passant) board[mv.to + (white ? 8 : -8)] = '';
  board[mv.to] = mv.promotion
    ? (white ? mv.promotion.toUpperCase() : mv.promotion) : mv.piece;
  if (mv.castle) {
    const [rookFrom, rookTo] = mv.castle === 'K'
      ? (white ? [63, 61] : [7, 5]) : (white ? [56, 59] : [0, 3]);
    board[rookTo] = board[rookFrom]; board[rookFrom] = '';
  }
  if (mv.piece === 'K') { castling.wK = castling.wQ = false; }
  if (mv.piece === 'k') { castling.bK = castling.bQ = false; }
  const rookRights = { 63: 'wK', 56: 'wQ', 7: 'bK', 0: 'bQ' };
  if (rookRights[mv.from]) castling[rookRights[mv.from]] = false;
  if (rookRights[mv.to]) castling[rookRights[mv.to]] = false;
  const notation = mv.castle ? (mv.castle === 'K' ? 'O-O' : 'O-O-O')
    : idxSq(mv.from) + (mv.capture ? 'x' : '-') + idxSq(mv.to)
      + (mv.promotion ? '=' + mv.promotion.toUpperCase() : '');
  return { ...st, board, castling,
    turn: white ? 'black' : 'white',
    en_passant: mv.double ? (mv.from + mv.to) / 2 : null,
    halfmove: (mv.piece.toLowerCase() === 'p' || mv.capture) ? 0 : st.halfmove + 1,
    fullmove: st.fullmove + (white ? 0 : 1),
    history: [...st.history, notation], check: false, result: '', winner: '' };
}
function chessLegalMoves(st, color) {
  const white = color === 'white';
  const kingPiece = white ? 'K' : 'k';
  return chessPseudoMoves(st, color).filter((mv) => {
    const next = chessApply(st, mv);
    return !chessAttacked(next.board, next.board.indexOf(kingPiece), !white);
  });
}
// After a move: set check / checkmate / stalemate / 50-move draw on state.
function chessSettle(st) {
  const whiteToMove = st.turn === 'white';
  const kingSq = st.board.indexOf(whiteToMove ? 'K' : 'k');
  st.check = chessAttacked(st.board, kingSq, !whiteToMove);
  const legal = chessLegalMoves(st, st.turn);
  if (legal.length === 0) {
    if (st.check) { st.result = 'checkmate'; st.winner = whiteToMove ? 'black' : 'white'; }
    else { st.result = 'stalemate'; st.winner = 'draw'; }
  } else if (st.halfmove >= 100) { st.result = 'draw'; st.winner = 'draw'; }
  return st;
}
const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function chessComputerMove(st) { // black: capture-preferring, slight random
  const legal = chessLegalMoves(st, 'black');
  if (!legal.length) return st;
  let best = null, bestScore = -Infinity;
  for (const mv of legal) {
    let score = Math.random() * 0.9;
    if (mv.capture) score += PIECE_VALUE[mv.capture.toLowerCase()] * 10
      - PIECE_VALUE[mv.piece.toLowerCase()];
    if (mv.promotion) score += 80;
    if (mv.castle) score += 3;
    const next = chessApply(st, mv);
    if (chessAttacked(next.board, next.board.indexOf('K'), false)) score += 5;
    if (score > bestScore) { bestScore = score; best = mv; }
  }
  return chessSettle(chessApply(st, best));
}

// ================= ludo (simplified, labelled) =================
// Progress per token: -1 base, 0..50 shared 52-track, 51..56 home column,
// 57 finished. No safe squares; capture sends opponent token to base.
const LUDO_NOTE = 'সরলীকৃত লুডো: নিরাপদ ঘর নেই, একই ঘরে গেলে প্রতিপক্ষের গুটি বেসে ফেরে; ৬ না পেলে গুটি বের হয় না, ৬ পেলে আবার চাল';
const LUDO_START = () => ({ positions: { white: [-1, -1, -1, -1], black: [-1, -1, -1, -1] },
  turn: 'white', last_dice: null, winner: '', note: LUDO_NOTE });
function ludoApply(st, color, token, dice) {
  const foe = color === 'white' ? 'black' : 'white';
  const pos = st.positions[color][token];
  let moved = false, captured = false;
  if (pos === -1 && dice === 6) { st.positions[color][token] = 0; moved = true; }
  else if (pos >= 0 && pos + dice <= 57) { st.positions[color][token] = pos + dice; moved = true; }
  if (moved) {
    const p = st.positions[color][token];
    if (p <= 50) {
      const abs = ((color === 'white' ? 0 : 26) + p) % 52;
      st.positions[foe] = st.positions[foe].map((fp) => {
        if (fp >= 0 && fp <= 50 && ((foe === 'white' ? 0 : 26) + fp) % 52 === abs) {
          captured = true; return -1;
        }
        return fp;
      });
    }
  }
  if (st.positions[color].every((p) => p === 57)) st.winner = color;
  st.last_dice = dice;
  if (!st.winner && dice !== 6) st.turn = foe;
  return { moved, captured };
}
function ludoComputerTurn(st) { // black plays until turn passes back
  let guard = 0;
  while (!st.winner && st.turn === 'black' && guard++ < 50) {
    const dice = 1 + Math.floor(Math.random() * 6);
    // choose: leave base > capture > finish > furthest movable > first
    let choice = 0, bestScore = -Infinity;
    for (let t = 0; t < 4; t++) {
      const pos = st.positions.black[t];
      let score = Math.random();
      if (pos === -1 && dice === 6) score += 50;
      else if (pos >= 0 && pos + dice === 57) score += 40;
      else if (pos >= 0 && pos + dice <= 57) {
        score += pos;
        const np = pos + dice;
        if (np <= 50 && st.positions.white.some((wp) =>
          wp >= 0 && wp <= 50 && wp % 52 === (26 + np) % 52)) score += 30;
      } else score -= 100;
      if (score > bestScore) { bestScore = score; choice = t; }
    }
    ludoApply(st, 'black', choice, dice);
  }
  return st;
}

export async function handlePhase9(ctx) {
  const { url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, audit, pushEvent, isStaff, rateLimited, S, db } = ctx;
  const ROOTS = ['pos', 'delivery', 'home-services', 'freelance', 'school',
    'mcq', 'tournaments', 'board-games', 'watch-party', 'invitations',
    'certificates', 'health9', 'vault', 'agri-advice', 'market9', 'driving',
    'family', 'villages'];
  if (!ROOTS.includes(seg[0])) return false;

  const param = (k) => (url.searchParams.get(k) || '').trim();
  const term = (k) => param(k).replace(/[%_]/g, '');
  const like = (v) => '%' + v + '%';
  const ok = (data, status = 200) => { send(ctx.res, status, data); return true; };
  const fail = (status, msg) => { err(ctx.res, status, msg); return true; };
  const staffOnly = () => {
    if (needAuth()) return true;
    if (!isStaff(me)) { err(ctx.res, 403, 'শুধু অ্যাডমিন/মডারেটর এই কাজ করতে পারবেন'); return true; }
    return false;
  };
  const idAt = (i) => (/^\d+$/.test(seg[i] || '') ? Number(seg[i]) : null);
  const num = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(toEnDigits(v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : NaN;
  };
  const userName = (id) => (id ? (one('SELECT name FROM users WHERE id=?', id)?.name || '') : '');
  const uniqueCode = (table, col, prefix, len = 8) => {
    for (let i = 0; i < 20; i++) {
      const c = code(prefix, len);
      if (!one(`SELECT id FROM ${table} WHERE ${col}=?`, c)) return c;
    }
    return code(prefix, len + 4);
  };

  // ================= ১. দোকান / POS (owner-only, staff-ও নয়) =================
  const saleOut = (s) => ({ id: s.id, customer_id: s.customer_id,
    customer_name: s.customer_name, customer_phone: s.customer_phone,
    total: s.total, paid: s.paid, due: s.due,
    items: parseJson(s.items, []), created_at: s.created_at });
  if (seg[0] === 'pos' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const products = q('SELECT * FROM pos_products WHERE owner_id=? ORDER BY id DESC', me.id);
    const sales = q('SELECT * FROM pos_sales WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id)
      .map(saleOut);
    const customers = q(`SELECT c.*,
        COALESCE((SELECT SUM(due) FROM pos_sales WHERE customer_id=c.id),0) due_balance,
        (SELECT COUNT(*) FROM pos_sales WHERE customer_id=c.id) sales_count
      FROM pos_customers c WHERE c.owner_id=? ORDER BY c.id DESC`, me.id);
    const today = dhakaToday();
    const agg = one(`SELECT
        COALESCE(SUM(CASE WHEN date(created_at,'+6 hours')=? THEN total END),0) today_total,
        COALESCE(SUM(CASE WHEN substr(date(created_at,'+6 hours'),1,7)=? THEN total END),0) month_total,
        COALESCE(SUM(due),0) total_due, COUNT(*) sales_count
      FROM pos_sales WHERE owner_id=?`, today, today.slice(0, 7), me.id);
    return ok({ products, sales, customers,
      summary: { today_total: round2(agg.today_total), month_total: round2(agg.month_total),
        total_due: round2(agg.total_due), sales_count: agg.sales_count } });
  }
  if (seg[0] === 'pos' && seg[1] === 'products' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 200), price = num(body.price), stock = num(body.stock);
    if (!name) return fail(400, 'পণ্যের নাম দিন');
    if (Number.isNaN(price) || price === null || price < 0) return fail(400, 'দাম সংখ্যায় দিন');
    if (Number.isNaN(stock) || (stock !== null && stock < 0)) return fail(400, 'স্টক সংখ্যায় দিন');
    const r = run('INSERT INTO pos_products(owner_id,name,price,stock,unit) VALUES(?,?,?,?,?)',
      me.id, name, round2(price), Math.trunc(stock || 0), S(body.unit, 40));
    return ok({ product: one('SELECT * FROM pos_products WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'pos' && seg[1] === 'products' && seg[3] === 'stock' && method === 'POST') {
    if (needAuth()) return true;
    const p = idAt(2) && one('SELECT * FROM pos_products WHERE id=?', idAt(2));
    if (!p) return fail(404, 'পণ্য পাওয়া যায়নি');
    if (p.owner_id !== me.id) return fail(403, 'শুধু নিজের দোকানের পণ্য বদলানো যাবে');
    const stock = num(body.stock);
    if (Number.isNaN(stock) || stock === null || stock < 0) return fail(400, 'স্টক সংখ্যায় দিন');
    run("UPDATE pos_products SET stock=?, updated_at=datetime('now') WHERE id=?",
      Math.trunc(stock), p.id);
    return ok({ product: one('SELECT * FROM pos_products WHERE id=?', p.id) });
  }
  if (seg[0] === 'pos' && seg[1] === 'sales' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) return fail(400, 'কমপক্ষে একটি পণ্য দিন');
    const wanted = new Map();
    for (const it of rawItems) {
      const pid = Number(it?.product_id), qty = Math.trunc(num(it?.qty) ?? NaN);
      if (!Number.isInteger(pid) || !(qty > 0)) return fail(400, 'প্রতিটি পণ্যের পরিমাণ ঠিক করে দিন');
      wanted.set(pid, (wanted.get(pid) || 0) + qty);
    }
    const lines = [];
    let total = 0;
    for (const [pid, qty] of wanted) {
      const p = one('SELECT * FROM pos_products WHERE id=? AND owner_id=?', pid, me.id);
      if (!p) return fail(400, 'পণ্য পাওয়া যায়নি (শুধু নিজের দোকানের পণ্য বিক্রি করা যাবে)');
      if (p.stock < qty) return fail(400, `স্টকে নেই: ${p.name} (আছে ${p.stock}, চেয়েছেন ${qty})`);
      lines.push({ product_id: p.id, name: p.name, price: p.price, qty,
        line_total: round2(p.price * qty) });
      total += p.price * qty;
    }
    total = round2(total);
    const paidIn = num(body.paid);
    if (Number.isNaN(paidIn) || (paidIn !== null && paidIn < 0)) return fail(400, 'জমা টাকা সংখ্যায় দিন');
    const paid = round2(Math.min(paidIn || 0, total));
    const customerName = S(body.customer_name, 200), customerPhone = S(body.customer_phone, 40);
    let saleId;
    db.exec('BEGIN');
    try {
      let customerId = null;
      if (customerName || customerPhone) {
        const existing = customerPhone
          ? one('SELECT * FROM pos_customers WHERE owner_id=? AND phone=?', me.id, customerPhone)
          : one('SELECT * FROM pos_customers WHERE owner_id=? AND name=?', me.id, customerName);
        if (existing) {
          customerId = existing.id;
          if (customerName && existing.name !== customerName)
            run('UPDATE pos_customers SET name=? WHERE id=?', customerName, existing.id);
        } else {
          const cr = run('INSERT INTO pos_customers(owner_id,name,phone) VALUES(?,?,?)',
            me.id, customerName, customerPhone);
          customerId = Number(cr.lastInsertRowid);
        }
      }
      const r = run(`INSERT INTO pos_sales(owner_id,customer_id,customer_name,customer_phone,total,paid,due,items)
        VALUES(?,?,?,?,?,?,?,?)`, me.id, customerId, customerName, customerPhone,
        total, paid, round2(total - paid), JSON.stringify(lines));
      saleId = Number(r.lastInsertRowid);
      for (const l of lines) {
        run(`INSERT INTO pos_sale_items(sale_id,product_id,name,price,qty,line_total)
          VALUES(?,?,?,?,?,?)`, saleId, l.product_id, l.name, l.price, l.qty, l.line_total);
        run("UPDATE pos_products SET stock=stock-?, updated_at=datetime('now') WHERE id=?",
          l.qty, l.product_id);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return ok({ sale: saleOut(one('SELECT * FROM pos_sales WHERE id=?', saleId)) }, 201);
  }
  if (seg[0] === 'pos' && seg[1] === 'sales' && seg[3] === 'pay' && method === 'POST') {
    if (needAuth()) return true;
    const s = idAt(2) && one('SELECT * FROM pos_sales WHERE id=?', idAt(2));
    if (!s) return fail(404, 'বিক্রি পাওয়া যায়নি');
    if (s.owner_id !== me.id) return fail(403, 'শুধু নিজের দোকানের বাকি আদায় করা যাবে');
    const amount = num(body.amount);
    if (Number.isNaN(amount) || amount === null || amount <= 0) return fail(400, 'টাকার পরিমাণ দিন');
    const applied = round2(Math.min(amount, s.due));
    run("UPDATE pos_sales SET paid=paid+?, due=due-?, updated_at=datetime('now') WHERE id=?",
      applied, applied, s.id);
    return ok({ sale: saleOut(one('SELECT * FROM pos_sales WHERE id=?', s.id)), applied });
  }
  if (seg[0] === 'pos' && seg[1] === 'sales' && seg[2] && !seg[3] && method === 'GET') {
    if (needAuth()) return true;
    const s = idAt(2) && one('SELECT * FROM pos_sales WHERE id=?', idAt(2));
    if (!s) return fail(404, 'বিক্রি পাওয়া যায়নি');
    if (s.owner_id !== me.id) return fail(403, 'এই বিক্রির তথ্য শুধু দোকানের মালিক দেখতে পারবেন');
    return ok({ sale: saleOut(s) });
  }

  // ================= ২. ডেলিভারি (delivery) =================
  const riderOut = (r) => r && ({ id: r.id, user_id: r.user_id,
    name: userName(r.user_id), area: r.area, phone: r.phone, vehicle: r.vehicle,
    created_at: r.created_at });
  const orderOut = (o, { publicView = false } = {}) => {
    const rider = o.rider_id ? one('SELECT * FROM delivery_riders WHERE id=?', o.rider_id) : null;
    const base = { id: o.id, tracking_code: o.tracking_code, title: o.title,
      from_area: o.from_area, to_area: o.to_area, charge: o.charge,
      status: o.status, created_at: o.created_at, updated_at: o.updated_at,
      rider_id: o.rider_id, rider_name: rider ? userName(rider.user_id) : '' };
    if (publicView) return base;
    return { ...base, customer_id: o.customer_id, customer_name: userName(o.customer_id),
      receiver_name: o.receiver_name, receiver_phone: o.receiver_phone, note: o.note,
      rider_phone: rider ? rider.phone : '',
      is_mine: !!me && o.customer_id === me.id,
      is_my_delivery: !!me && !!rider && rider.user_id === me.id };
  };
  if (seg[0] === 'delivery' && seg[1] === 'rider' && method === 'POST') {
    if (needAuth()) return true;
    run(`INSERT INTO delivery_riders(user_id,area,phone,vehicle) VALUES(?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET area=excluded.area, phone=excluded.phone,
        vehicle=excluded.vehicle, updated_at=datetime('now')`,
      me.id, S(body.area, 200), S(body.phone, 40), S(body.vehicle, 100));
    return ok({ rider: riderOut(one('SELECT * FROM delivery_riders WHERE user_id=?', me.id)) }, 201);
  }
  if (seg[0] === 'delivery' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const orders = q(`SELECT o.* FROM delivery_orders o
        LEFT JOIN delivery_riders r ON r.id=o.rider_id
      WHERE o.customer_id=? OR r.user_id=? OR (o.status='pending' AND o.rider_id IS NULL)
      ORDER BY o.id DESC LIMIT 200`, me.id, me.id).map((o) => orderOut(o));
    const riders = q('SELECT * FROM delivery_riders ORDER BY id DESC LIMIT 200').map(riderOut);
    const myRider = one('SELECT * FROM delivery_riders WHERE user_id=?', me.id);
    return ok({ orders, riders, my_rider: myRider ? riderOut(myRider) : null });
  }
  if (seg[0] === 'delivery' && seg[1] === 'orders' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'কী পাঠাবেন তা লিখুন');
    const charge = num(body.charge);
    if (Number.isNaN(charge) || (charge !== null && charge < 0)) return fail(400, 'চার্জ সংখ্যায় দিন');
    const r = run(`INSERT INTO delivery_orders(customer_id,tracking_code,title,from_area,to_area,receiver_name,receiver_phone,charge,note)
      VALUES(?,?,?,?,?,?,?,?,?)`, me.id,
      uniqueCode('delivery_orders', 'tracking_code', 'JS', 8), title,
      S(body.from_area, 200), S(body.to_area, 200), S(body.receiver_name, 200),
      S(body.receiver_phone, 40), round2(charge || 0), S(body.note, 2000));
    return ok({ order: orderOut(one('SELECT * FROM delivery_orders WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'delivery' && seg[1] === 'track' && seg[2] && method === 'GET') {
    const o = one('SELECT * FROM delivery_orders WHERE tracking_code=?',
      decodeURIComponent(seg[2]).toUpperCase());
    if (!o) return fail(404, 'এই ট্র্যাকিং কোডে কোনো অর্ডার পাওয়া যায়নি');
    return ok({ order: orderOut(o, { publicView: true }) });
  }
  if (seg[0] === 'delivery' && seg[1] === 'orders' && seg[3] === 'claim' && method === 'POST') {
    if (needAuth()) return true;
    const o = idAt(2) && one('SELECT * FROM delivery_orders WHERE id=?', idAt(2));
    if (!o) return fail(404, 'অর্ডার পাওয়া যায়নি');
    const rider = one('SELECT * FROM delivery_riders WHERE user_id=?', me.id);
    if (!rider) return fail(403, 'আগে রাইডার হিসেবে নাম লেখান');
    if (o.rider_id || o.status !== 'pending') return fail(400, 'এই অর্ডার ইতিমধ্যে অন্য রাইডার নিয়েছেন');
    run("UPDATE delivery_orders SET rider_id=?, status='assigned', updated_at=datetime('now') WHERE id=?",
      rider.id, o.id);
    notify(o.customer_id, me.id, 'delivery', `${me.name} আপনার ডেলিভারি অর্ডারটি নিয়েছেন (${o.tracking_code})`, o.id);
    return ok({ order: orderOut(one('SELECT * FROM delivery_orders WHERE id=?', o.id)) });
  }
  if (seg[0] === 'delivery' && seg[1] === 'orders' && seg[3] === 'assign' && method === 'POST') {
    if (needAuth()) return true;
    const o = idAt(2) && one('SELECT * FROM delivery_orders WHERE id=?', idAt(2));
    if (!o) return fail(404, 'অর্ডার পাওয়া যায়নি');
    if (o.customer_id !== me.id) return fail(403, 'শুধু অর্ডারদাতা রাইডার বেছে দিতে পারবেন');
    if (['delivered', 'cancelled'].includes(o.status)) return fail(400, 'এই অর্ডার শেষ হয়ে গেছে');
    const rider = one('SELECT * FROM delivery_riders WHERE id=?', Number(body.rider_id));
    if (!rider) return fail(404, 'রাইডার পাওয়া যায়নি');
    run("UPDATE delivery_orders SET rider_id=?, status='assigned', updated_at=datetime('now') WHERE id=?",
      rider.id, o.id);
    notify(rider.user_id, me.id, 'delivery', `আপনাকে একটি ডেলিভারি দেওয়া হয়েছে: ${o.title} (${o.tracking_code})`, o.id);
    return ok({ order: orderOut(one('SELECT * FROM delivery_orders WHERE id=?', o.id)) });
  }
  if (seg[0] === 'delivery' && seg[1] === 'orders' && seg[3] === 'status' && method === 'POST') {
    if (needAuth()) return true;
    const o = idAt(2) && one('SELECT * FROM delivery_orders WHERE id=?', idAt(2));
    if (!o) return fail(404, 'অর্ডার পাওয়া যায়নি');
    if (!['picked', 'on-way', 'delivered', 'cancelled'].includes(body.status))
      return fail(400, 'অবস্থা বেছে নিন: picked, on-way, delivered বা cancelled');
    const rider = o.rider_id ? one('SELECT * FROM delivery_riders WHERE id=?', o.rider_id) : null;
    const isRider = !!rider && rider.user_id === me.id;
    const isCustomer = o.customer_id === me.id;
    if (body.status === 'cancelled' ? !(isRider || isCustomer) : !isRider)
      return fail(403, body.status === 'cancelled'
        ? 'শুধু রাইডার বা অর্ডারদাতা বাতিল করতে পারবেন'
        : 'শুধু দায়িত্বপ্রাপ্ত রাইডার অবস্থা বদলাতে পারবেন');
    if (o.status === 'delivered' || o.status === 'cancelled')
      return fail(400, 'এই অর্ডার শেষ হয়ে গেছে');
    run("UPDATE delivery_orders SET status=?, updated_at=datetime('now') WHERE id=?",
      body.status, o.id);
    const label = { picked: 'পণ্য তোলা হয়েছে', 'on-way': 'রাইডার পথে আছেন',
      delivered: 'ডেলিভারি সম্পন্ন হয়েছে', cancelled: 'অর্ডার বাতিল হয়েছে' }[body.status];
    notify(o.customer_id, me.id, 'delivery', `${label} (${o.tracking_code})`, o.id);
    if (isCustomer && rider) notify(rider.user_id, me.id, 'delivery',
      `অর্ডারদাতা অর্ডার বাতিল করেছেন (${o.tracking_code})`, o.id);
    return ok({ order: orderOut(one('SELECT * FROM delivery_orders WHERE id=?', o.id)) });
  }

  // ================= ৩. হোম সার্ভিস (home services) =================
  const providerOut = (p) => {
    const agg = one(`SELECT AVG(rating) avg, COUNT(*) c FROM home_service_reviews WHERE provider_id=?`, p.id);
    return { id: p.id, owner_id: p.owner_id, owner_name: userName(p.owner_id),
      name: p.name, cat: p.cat, area: p.area, phone: p.phone, details: p.details,
      rate: p.rate, avg_rating: agg.c ? Math.round(agg.avg * 10) / 10 : 0,
      reviews_count: agg.c, created_at: p.created_at };
  };
  const bookingOut = (b) => {
    const p = one('SELECT * FROM home_service_providers WHERE id=?', b.provider_id);
    const review = one('SELECT * FROM home_service_reviews WHERE booking_id=?', b.id);
    return { id: b.id, provider_id: b.provider_id,
      provider_name: p ? p.name : '', provider_owner_id: p ? p.owner_id : null,
      customer_id: b.customer_id, customer_name: userName(b.customer_id),
      date: b.date, details: b.details, address: b.address, phone: b.phone,
      status: b.status, review: review || null, created_at: b.created_at };
  };
  if (seg[0] === 'home-services' && !seg[1] && method === 'GET') {
    const qq = term('q'), cat = term('cat');
    const providers = q(`SELECT * FROM home_service_providers
      WHERE (?='' OR name LIKE ? OR area LIKE ? OR details LIKE ? OR cat LIKE ?)
        AND (?='' OR cat LIKE ?)
      ORDER BY id DESC LIMIT 200`,
      qq, like(qq), like(qq), like(qq), like(qq), cat, like(cat)).map(providerOut);
    const my_bookings = me ? q(`SELECT b.* FROM home_service_bookings b
        JOIN home_service_providers p ON p.id=b.provider_id
      WHERE b.customer_id=? OR p.owner_id=? ORDER BY b.id DESC LIMIT 100`,
      me.id, me.id).map(bookingOut) : [];
    return ok({ providers, my_bookings });
  }
  if (seg[0] === 'home-services' && seg[1] === 'providers' && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 200);
    if (!name) return fail(400, 'সেবাদাতার নাম দিন');
    const rate = num(body.rate);
    if (Number.isNaN(rate) || (rate !== null && rate < 0)) return fail(400, 'রেট সংখ্যায় দিন');
    const r = run(`INSERT INTO home_service_providers(owner_id,name,cat,area,phone,details,rate)
      VALUES(?,?,?,?,?,?,?)`, me.id, name, S(body.cat, 80), S(body.area, 200),
      S(body.phone, 40), S(body.details, 5000), round2(rate || 0));
    return ok({ provider: providerOut(one('SELECT * FROM home_service_providers WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'home-services' && seg[1] === 'bookings' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const p = one('SELECT * FROM home_service_providers WHERE id=?', Number(body.provider_id));
    if (!p) return fail(404, 'সেবাদাতা পাওয়া যায়নি');
    const r = run(`INSERT INTO home_service_bookings(provider_id,customer_id,date,details,address,phone)
      VALUES(?,?,?,?,?,?)`, p.id, me.id, S(body.date, 40), S(body.details, 5000),
      S(body.address, 1000), S(body.phone, 40));
    notify(p.owner_id, me.id, 'home_service', `${me.name} আপনার সেবা বুক করেছেন: ${p.name}`,
      Number(r.lastInsertRowid));
    return ok({ booking: bookingOut(one('SELECT * FROM home_service_bookings WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'home-services' && seg[1] === 'bookings' && seg[3] === 'status' && method === 'POST') {
    if (needAuth()) return true;
    const b = idAt(2) && one('SELECT * FROM home_service_bookings WHERE id=?', idAt(2));
    if (!b) return fail(404, 'বুকিং পাওয়া যায়নি');
    if (!['accepted', 'completed', 'cancelled'].includes(body.status))
      return fail(400, 'অবস্থা বেছে নিন: accepted, completed বা cancelled');
    const p = one('SELECT * FROM home_service_providers WHERE id=?', b.provider_id);
    const isProvider = p && p.owner_id === me.id;
    const isCustomer = b.customer_id === me.id;
    if (body.status === 'cancelled' ? !(isProvider || isCustomer) : !isProvider)
      return fail(403, body.status === 'cancelled'
        ? 'শুধু সেবাদাতা বা গ্রাহক বাতিল করতে পারবেন'
        : 'শুধু সেবাদাতা গ্রহণ/সম্পন্ন করতে পারবেন');
    if (b.status === 'completed' || b.status === 'cancelled')
      return fail(400, 'এই বুকিং শেষ হয়ে গেছে');
    run("UPDATE home_service_bookings SET status=?, updated_at=datetime('now') WHERE id=?",
      body.status, b.id);
    const label = { accepted: 'বুকিং গ্রহণ করা হয়েছে', completed: 'কাজ সম্পন্ন হয়েছে',
      cancelled: 'বুকিং বাতিল হয়েছে' }[body.status];
    notify(isProvider ? b.customer_id : (p ? p.owner_id : null), me.id, 'home_service',
      `${label}: ${p ? p.name : ''}`, b.id);
    return ok({ booking: bookingOut(one('SELECT * FROM home_service_bookings WHERE id=?', b.id)) });
  }
  if (seg[0] === 'home-services' && seg[1] === 'bookings' && seg[3] === 'review' && method === 'POST') {
    if (needAuth()) return true;
    const b = idAt(2) && one('SELECT * FROM home_service_bookings WHERE id=?', idAt(2));
    if (!b) return fail(404, 'বুকিং পাওয়া যায়নি');
    if (b.customer_id !== me.id) return fail(403, 'শুধু গ্রাহক রিভিউ দিতে পারবেন');
    if (b.status !== 'completed') return fail(400, 'কাজ সম্পন্ন হওয়ার পর রিভিউ দেওয়া যাবে');
    const rating = Math.trunc(num(body.rating) ?? NaN);
    if (!(rating >= 1 && rating <= 5)) return fail(400, 'রেটিং ১ থেকে ৫-এর মধ্যে দিন');
    run(`INSERT INTO home_service_reviews(booking_id,provider_id,customer_id,rating,text)
      VALUES(?,?,?,?,?) ON CONFLICT(booking_id) DO UPDATE SET rating=excluded.rating,
        text=excluded.text, updated_at=datetime('now')`,
      b.id, b.provider_id, me.id, rating, S(body.text, 2000));
    return ok({ booking: bookingOut(b),
      provider: providerOut(one('SELECT * FROM home_service_providers WHERE id=?', b.provider_id)) });
  }

  // ================= ৪. ফ্রিল্যান্স (freelance) =================
  const gigOut = (g) => ({ id: g.id, owner_id: g.owner_id,
    owner_name: userName(g.owner_id), title: g.title, cat: g.cat,
    budget: g.budget, deadline: g.deadline, details: g.details, status: g.status,
    assigned_to: g.assigned_to,
    assigned_name: g.assigned_to ? userName(g.assigned_to) : '',
    submission_note: g.submission_note, submission_link: g.submission_link,
    proposals_count: one('SELECT COUNT(*) c FROM freelance_proposals WHERE gig_id=?', g.id).c,
    proposals: (me && g.owner_id === me.id)
      ? q(`SELECT p.*, u.name freelancer_name FROM freelance_proposals p
            JOIN users u ON u.id=p.freelancer_id WHERE p.gig_id=? ORDER BY p.id DESC`, g.id)
      : undefined,
    created_at: g.created_at });
  if (seg[0] === 'freelance' && !seg[1] && method === 'GET') {
    const gigs = q('SELECT * FROM freelance_gigs ORDER BY id DESC LIMIT 200').map(gigOut);
    const my_proposals = me ? q(`SELECT p.*, g.title gig_title, g.status gig_status
        FROM freelance_proposals p JOIN freelance_gigs g ON g.id=p.gig_id
      WHERE p.freelancer_id=? ORDER BY p.id DESC`, me.id) : [];
    return ok({ gigs, my_proposals,
      note: 'পেমেন্ট এখনো অ্যাপে যুক্ত হয়নি (config-required) — টাকা লেনদেন নিজেদের মধ্যে বুঝে করুন' });
  }
  if (seg[0] === 'freelance' && seg[1] === 'gigs' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'কাজের শিরোনাম দিন');
    const budget = num(body.budget);
    if (Number.isNaN(budget) || (budget !== null && budget < 0)) return fail(400, 'বাজেট সংখ্যায় দিন');
    const r = run(`INSERT INTO freelance_gigs(owner_id,title,cat,budget,deadline,details)
      VALUES(?,?,?,?,?,?)`, me.id, title, S(body.cat, 80), round2(budget || 0),
      S(body.deadline, 40), S(body.details, 10000));
    return ok({ gig: gigOut(one('SELECT * FROM freelance_gigs WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'freelance' && seg[1] === 'gigs' && seg[3] === 'proposals' && method === 'POST') {
    if (needAuth()) return true;
    const g = idAt(2) && one('SELECT * FROM freelance_gigs WHERE id=?', idAt(2));
    if (!g) return fail(404, 'কাজ পাওয়া যায়নি');
    if (g.owner_id === me.id) return fail(400, 'নিজের কাজে প্রস্তাব দেওয়া যায় না');
    if (g.status !== 'open') return fail(400, 'এই কাজে আর প্রস্তাব দেওয়া যাবে না');
    const price = num(body.price), days = Math.trunc(num(body.days) ?? NaN);
    if (Number.isNaN(price) || price === null || price < 0) return fail(400, 'দাম সংখ্যায় দিন');
    if (!(days >= 1 && days <= 3650)) return fail(400, 'কত দিনে শেষ করবেন তা দিন');
    run(`INSERT INTO freelance_proposals(gig_id,freelancer_id,price,days,message)
      VALUES(?,?,?,?,?) ON CONFLICT(gig_id,freelancer_id) DO UPDATE SET
        price=excluded.price, days=excluded.days, message=excluded.message,
        status='pending', updated_at=datetime('now')`,
      g.id, me.id, round2(price), days, S(body.message, 5000));
    notify(g.owner_id, me.id, 'freelance', `${me.name} আপনার কাজে প্রস্তাব দিয়েছেন: ${g.title}`, g.id);
    const proposal = one('SELECT * FROM freelance_proposals WHERE gig_id=? AND freelancer_id=?',
      g.id, me.id);
    return ok({ proposal }, 201);
  }
  if (seg[0] === 'freelance' && seg[1] === 'proposals' && seg[3] === 'status' && method === 'POST') {
    if (needAuth()) return true;
    const p = idAt(2) && one('SELECT * FROM freelance_proposals WHERE id=?', idAt(2));
    if (!p) return fail(404, 'প্রস্তাব পাওয়া যায়নি');
    const g = one('SELECT * FROM freelance_gigs WHERE id=?', p.gig_id);
    if (!g || g.owner_id !== me.id) return fail(403, 'শুধু কাজের মালিক সিদ্ধান্ত নিতে পারবেন');
    if (!['accepted', 'rejected'].includes(body.status))
      return fail(400, 'অবস্থা বেছে নিন: accepted বা rejected');
    if (body.status === 'accepted') {
      if (g.status !== 'open') return fail(400, 'এই কাজ ইতিমধ্যে কাউকে দেওয়া হয়েছে');
      run("UPDATE freelance_proposals SET status='rejected', updated_at=datetime('now') WHERE gig_id=? AND id<>?",
        g.id, p.id);
      run("UPDATE freelance_proposals SET status='accepted', updated_at=datetime('now') WHERE id=?", p.id);
      run(`UPDATE freelance_gigs SET status='assigned', assigned_to=?, updated_at=datetime('now')
        WHERE id=?`, p.freelancer_id, g.id);
      notify(p.freelancer_id, me.id, 'freelance', `আপনার প্রস্তাব গ্রহণ করা হয়েছে: ${g.title}`, g.id);
    } else {
      run("UPDATE freelance_proposals SET status='rejected', updated_at=datetime('now') WHERE id=?", p.id);
      notify(p.freelancer_id, me.id, 'freelance', `আপনার প্রস্তাব গ্রহণ করা হয়নি: ${g.title}`, g.id);
    }
    return ok({ proposal: one('SELECT * FROM freelance_proposals WHERE id=?', p.id),
      gig: gigOut(one('SELECT * FROM freelance_gigs WHERE id=?', g.id)) });
  }
  if (seg[0] === 'freelance' && seg[1] === 'gigs' && seg[3] === 'submit' && method === 'POST') {
    if (needAuth()) return true;
    const g = idAt(2) && one('SELECT * FROM freelance_gigs WHERE id=?', idAt(2));
    if (!g) return fail(404, 'কাজ পাওয়া যায়নি');
    if (g.assigned_to !== me.id) return fail(403, 'শুধু দায়িত্বপ্রাপ্ত ফ্রিল্যান্সার কাজ জমা দিতে পারবেন');
    if (!['assigned', 'submitted'].includes(g.status)) return fail(400, 'এই কাজ এখন জমা দেওয়ার অবস্থায় নেই');
    run(`UPDATE freelance_gigs SET status='submitted', submission_note=?, submission_link=?,
        updated_at=datetime('now') WHERE id=?`,
      S(body.note, 5000), S(body.link, 2000), g.id);
    notify(g.owner_id, me.id, 'freelance', `${me.name} কাজ জমা দিয়েছেন: ${g.title}`, g.id);
    return ok({ gig: gigOut(one('SELECT * FROM freelance_gigs WHERE id=?', g.id)) });
  }
  if (seg[0] === 'freelance' && seg[1] === 'gigs' && seg[3] === 'complete' && method === 'POST') {
    if (needAuth()) return true;
    const g = idAt(2) && one('SELECT * FROM freelance_gigs WHERE id=?', idAt(2));
    if (!g) return fail(404, 'কাজ পাওয়া যায়নি');
    if (g.owner_id !== me.id) return fail(403, 'শুধু কাজের মালিক সম্পন্ন ঘোষণা করতে পারবেন');
    if (!['assigned', 'submitted'].includes(g.status)) return fail(400, 'এই কাজ এখন সম্পন্ন করার অবস্থায় নেই');
    run("UPDATE freelance_gigs SET status='completed', updated_at=datetime('now') WHERE id=?", g.id);
    if (g.assigned_to) notify(g.assigned_to, me.id, 'freelance',
      `কাজ সম্পন্ন ঘোষণা করা হয়েছে: ${g.title}`, g.id);
    return ok({ gig: gigOut(one('SELECT * FROM freelance_gigs WHERE id=?', g.id)),
      payment_status: 'config_required',
      note: 'পেমেন্ট এখনো অ্যাপে যুক্ত হয়নি (config-required) — টাকা লেনদেন নিজেদের মধ্যে বুঝে করুন' });
  }

  // ================= ৫. শিক্ষাপ্রতিষ্ঠান (school, detail owner-only) =================
  const institutionPublic = (i) => ({ id: i.id, owner_id: i.owner_id,
    owner_name: userName(i.owner_id), name: i.name, kind: i.kind, area: i.area,
    details: i.details, created_at: i.created_at });
  // returns institution or null after sending error (owner-only, no staff bypass)
  const ownInstitution = (id) => {
    const inst = id && one('SELECT * FROM school_institutions WHERE id=?', id);
    if (!inst) { fail(404, 'প্রতিষ্ঠান পাওয়া যায়নি'); return null; }
    if (inst.owner_id !== me.id) {
      fail(403, 'প্রতিষ্ঠানের ভেতরের তথ্য শুধু মালিক দেখতে পারবেন');
      return null;
    }
    return inst;
  };
  if (seg[0] === 'school' && !seg[1] && method === 'GET') {
    const institutions = q('SELECT * FROM school_institutions ORDER BY id DESC LIMIT 200')
      .map(institutionPublic);
    const mine = me ? q('SELECT * FROM school_institutions WHERE owner_id=? ORDER BY id DESC',
      me.id).map(institutionPublic) : [];
    return ok({ institutions, mine });
  }
  if (seg[0] === 'school' && seg[1] === 'institutions' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 300);
    if (!name) return fail(400, 'প্রতিষ্ঠানের নাম দিন');
    if (!['school', 'madrasa', 'coaching'].includes(body.kind))
      return fail(400, 'ধরন বেছে নিন: school, madrasa বা coaching');
    const r = run(`INSERT INTO school_institutions(owner_id,name,kind,area,details)
      VALUES(?,?,?,?,?)`, me.id, name, body.kind, S(body.area, 200), S(body.details, 5000));
    return ok({ institution: institutionPublic(one(
      'SELECT * FROM school_institutions WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'school' && seg[1] === 'institutions' && seg[2] && !seg[3] && method === 'GET') {
    if (needAuth()) return true;
    const inst = ownInstitution(idAt(2));
    if (!inst) return true;
    const classes = q(`SELECT c.*,
        (SELECT COUNT(*) FROM school_students WHERE class_id=c.id) students_count
      FROM school_classes c WHERE c.institution_id=? ORDER BY c.id`, inst.id);
    const students = q(`SELECT s.*, c.name class_name FROM school_students s
        LEFT JOIN school_classes c ON c.id=s.class_id
      WHERE s.institution_id=? ORDER BY s.class_id, s.roll, s.id LIMIT 1000`, inst.id);
    const attendance = q(`SELECT a.*, s.name student_name FROM school_attendance a
        JOIN school_students s ON s.id=a.student_id
      WHERE a.institution_id=? ORDER BY a.date DESC, a.id DESC LIMIT 500`, inst.id);
    const results = q(`SELECT r.*, s.name student_name,
        CASE WHEN r.total>0 THEN ROUND(r.marks*100.0/r.total,1) END percent
      FROM school_results r JOIN school_students s ON s.id=r.student_id
      WHERE r.institution_id=? ORDER BY r.id DESC LIMIT 500`, inst.id);
    const fees = q(`SELECT f.*, s.name student_name, (f.amount-f.paid) due
      FROM school_fees f JOIN school_students s ON s.id=f.student_id
      WHERE f.institution_id=? ORDER BY f.id DESC LIMIT 500`, inst.id);
    const today = dhakaToday();
    const attToday = one(`SELECT COUNT(*) total, COALESCE(SUM(present),0) present
      FROM school_attendance WHERE institution_id=? AND date=?`, inst.id, today);
    const feeAgg = one(`SELECT COALESCE(SUM(amount),0) total, COALESCE(SUM(paid),0) paid
      FROM school_fees WHERE institution_id=?`, inst.id);
    return ok({ institution: institutionPublic(inst), classes, students,
      attendance, results, fees,
      summary: { classes_count: classes.length, students_count: students.length,
        attendance_today: { date: today, present: attToday.present, total: attToday.total },
        fees_total: round2(feeAgg.total), fees_paid: round2(feeAgg.paid),
        fees_due: round2(feeAgg.total - feeAgg.paid) } });
  }
  if (seg[0] === 'school' && seg[1] === 'institutions' && seg[3] && method === 'POST') {
    if (needAuth()) return true;
    const inst = ownInstitution(idAt(2));
    if (!inst) return true;
    const studentOf = (sid) => one(
      'SELECT * FROM school_students WHERE id=? AND institution_id=?', Number(sid), inst.id);
    if (seg[3] === 'classes') {
      const name = S(body.name, 200);
      if (!name) return fail(400, 'শ্রেণির নাম দিন');
      const r = run('INSERT INTO school_classes(institution_id,name) VALUES(?,?)', inst.id, name);
      return ok({ class: one('SELECT * FROM school_classes WHERE id=?',
        Number(r.lastInsertRowid)) }, 201);
    }
    if (seg[3] === 'students') {
      const name = S(body.name, 200);
      if (!name) return fail(400, 'শিক্ষার্থীর নাম দিন');
      let classId = null;
      if (body.class_id) {
        const cls = one('SELECT * FROM school_classes WHERE id=? AND institution_id=?',
          Number(body.class_id), inst.id);
        if (!cls) return fail(400, 'শ্রেণি পাওয়া যায়নি');
        classId = cls.id;
      }
      const r = run(`INSERT INTO school_students(institution_id,class_id,name,roll,guardian_phone)
        VALUES(?,?,?,?,?)`, inst.id, classId, name, S(body.roll, 40),
        S(body.guardian_phone, 40));
      return ok({ student: one('SELECT * FROM school_students WHERE id=?',
        Number(r.lastInsertRowid)) }, 201);
    }
    if (seg[3] === 'attendance') {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(S(body.date, 10)) ? S(body.date, 10) : dhakaToday();
      const records = Array.isArray(body.records) ? body.records : [];
      if (!records.length) return fail(400, 'হাজিরার তালিকা দিন');
      for (const rec of records)
        if (!studentOf(rec?.student_id)) return fail(400, 'শিক্ষার্থী পাওয়া যায়নি');
      db.exec('BEGIN');
      try {
        for (const rec of records)
          run(`INSERT INTO school_attendance(institution_id,student_id,date,present)
            VALUES(?,?,?,?) ON CONFLICT(student_id,date) DO UPDATE SET present=excluded.present`,
            inst.id, Number(rec.student_id), date,
            (rec.present === true || rec.present === 1 || rec.present === '1') ? 1 : 0);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      const attendance = q(`SELECT a.*, s.name student_name FROM school_attendance a
          JOIN school_students s ON s.id=a.student_id
        WHERE a.institution_id=? AND a.date=? ORDER BY a.id`, inst.id, date);
      return ok({ date, attendance,
        present: attendance.filter((a) => a.present).length, total: attendance.length }, 201);
    }
    if (seg[3] === 'results') {
      const student = studentOf(body.student_id);
      if (!student) return fail(400, 'শিক্ষার্থী পাওয়া যায়নি');
      const marks = num(body.marks), total = num(body.total);
      if (Number.isNaN(marks) || marks === null || marks < 0
        || Number.isNaN(total) || total === null || total <= 0)
        return fail(400, 'নম্বর ও মোট নম্বর সংখ্যায় দিন');
      const r = run(`INSERT INTO school_results(institution_id,student_id,exam,subject,marks,total)
        VALUES(?,?,?,?,?,?)`, inst.id, student.id, S(body.exam, 200),
        S(body.subject, 200), marks, total);
      return ok({ result: one('SELECT * FROM school_results WHERE id=?',
        Number(r.lastInsertRowid)) }, 201);
    }
    if (seg[3] === 'fees') {
      const student = studentOf(body.student_id);
      if (!student) return fail(400, 'শিক্ষার্থী পাওয়া যায়নি');
      const amount = num(body.amount), paid = num(body.paid);
      if (Number.isNaN(amount) || amount === null || amount < 0
        || Number.isNaN(paid) || (paid !== null && paid < 0))
        return fail(400, 'ফির পরিমাণ সংখ্যায় দিন');
      const r = run(`INSERT INTO school_fees(institution_id,student_id,month,amount,paid)
        VALUES(?,?,?,?,?)`, inst.id, student.id, S(body.month, 40),
        round2(amount), round2(Math.min(paid || 0, amount)));
      const fee = one('SELECT * FROM school_fees WHERE id=?', Number(r.lastInsertRowid));
      return ok({ fee: { ...fee, due: round2(fee.amount - fee.paid) } }, 201);
    }
    return fail(404, 'পাওয়া যায়নি');
  }

  // ================= ৬. MCQ পরীক্ষা (server-timed) =================
  const examOut = (e) => ({ id: e.id, creator_id: e.creator_id,
    creator_name: userName(e.creator_id), title: e.title, subject: e.subject,
    duration_min: e.duration_min, one_attempt: !!e.one_attempt,
    questions_count: one('SELECT COUNT(*) c FROM mcq_questions WHERE exam_id=?', e.id).c,
    attempts_count: one('SELECT COUNT(*) c FROM mcq_attempts WHERE exam_id=? AND submitted_at<>\'\'', e.id).c,
    created_at: e.created_at });
  const attemptOut = (a) => ({ id: a.id, exam_id: a.exam_id, user_id: a.user_id,
    started_at: a.started_at, deadline: a.deadline, submitted_at: a.submitted_at,
    score: a.score, total: a.total, percent: a.percent,
    timed_out: !!a.timed_out, created_at: a.created_at });
  if (seg[0] === 'mcq' && !seg[1] && method === 'GET') {
    const exams = q('SELECT * FROM mcq_exams ORDER BY id DESC LIMIT 200').map(examOut);
    const my_attempts = me ? q(`SELECT a.*, e.title exam_title FROM mcq_attempts a
        JOIN mcq_exams e ON e.id=a.exam_id
      WHERE a.user_id=? ORDER BY a.id DESC LIMIT 100`, me.id)
      .map((a) => ({ ...attemptOut(a), exam_title: a.exam_title })) : [];
    return ok({ exams, my_attempts });
  }
  if (seg[0] === 'mcq' && seg[1] === 'exams' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'পরীক্ষার শিরোনাম দিন');
    const duration = Math.trunc(num(body.duration_min) ?? NaN);
    if (!(duration >= 1 && duration <= 600)) return fail(400, 'সময় মিনিটে দিন (১–৬০০)');
    const questions = Array.isArray(body.questions) ? body.questions : [];
    if (!questions.length || questions.length > 200)
      return fail(400, 'কমপক্ষে একটি প্রশ্ন দিন (সর্বোচ্চ ২০০)');
    const clean = [];
    for (const item of questions) {
      const qText = S(item?.q, 2000);
      const options = Array.isArray(item?.options)
        ? item.options.map((o) => S(o, 500)).filter(Boolean) : [];
      const answerIndex = Math.trunc(num(item?.answer_index) ?? NaN);
      if (!qText || options.length < 2
        || !(answerIndex >= 0 && answerIndex < options.length))
        return fail(400, 'প্রতিটি প্রশ্নে প্রশ্ন, কমপক্ষে ২টি অপশন ও সঠিক উত্তরের নম্বর দিন');
      clean.push({ q: qText, options, answer_index: answerIndex });
    }
    let examId;
    db.exec('BEGIN');
    try {
      const r = run(`INSERT INTO mcq_exams(creator_id,title,subject,duration_min,one_attempt)
        VALUES(?,?,?,?,?)`, me.id, title, S(body.subject, 200), duration,
        body.one_attempt ? 1 : 0);
      examId = Number(r.lastInsertRowid);
      clean.forEach((item, idx) => run(
        'INSERT INTO mcq_questions(exam_id,idx,q,options,answer_index) VALUES(?,?,?,?,?)',
        examId, idx, item.q, JSON.stringify(item.options), item.answer_index));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return ok({ exam: examOut(one('SELECT * FROM mcq_exams WHERE id=?', examId)) }, 201);
  }
  if (seg[0] === 'mcq' && seg[1] === 'exams' && seg[3] === 'start' && method === 'POST') {
    if (needAuth()) return true;
    const exam = idAt(2) && one('SELECT * FROM mcq_exams WHERE id=?', idAt(2));
    if (!exam) return fail(404, 'পরীক্ষা পাওয়া যায়নি');
    if (exam.one_attempt
      && one('SELECT id FROM mcq_attempts WHERE exam_id=? AND user_id=?', exam.id, me.id))
      return fail(400, 'এই পরীক্ষায় একবারই অংশ নেওয়া যায় — আপনি আগেই শুরু করেছেন');
    const started = new Date();
    const deadline = new Date(started.getTime() + exam.duration_min * 60_000);
    const questions = q('SELECT * FROM mcq_questions WHERE exam_id=? ORDER BY idx', exam.id);
    const r = run(`INSERT INTO mcq_attempts(exam_id,user_id,started_at,deadline,total)
      VALUES(?,?,?,?,?)`, exam.id, me.id, started.toISOString(),
      deadline.toISOString(), questions.length);
    return ok({ attempt_id: Number(r.lastInsertRowid),
      questions: questions.map((item) => ({ id: item.id, q: item.q,
        options: parseJson(item.options, []) })),
      duration_min: exam.duration_min, started_at: started.toISOString(),
      deadline: deadline.toISOString() }, 201);
  }
  if (seg[0] === 'mcq' && seg[1] === 'attempts' && seg[3] === 'submit' && method === 'POST') {
    if (needAuth()) return true;
    const attempt = idAt(2) && one('SELECT * FROM mcq_attempts WHERE id=?', idAt(2));
    if (!attempt) return fail(404, 'পরীক্ষার চেষ্টা পাওয়া যায়নি');
    if (attempt.user_id !== me.id) return fail(403, 'শুধু নিজের উত্তর জমা দেওয়া যাবে');
    if (attempt.submitted_at) return fail(400, 'উত্তর আগেই জমা দেওয়া হয়েছে');
    const exam = one('SELECT * FROM mcq_exams WHERE id=?', attempt.exam_id);
    const questions = q('SELECT * FROM mcq_questions WHERE exam_id=? ORDER BY idx', exam.id);
    const answers = Array.isArray(body.answers) ? body.answers : [];
    let score = 0;
    questions.forEach((item, idx) => {
      if (Math.trunc(num(answers[idx]) ?? NaN) === item.answer_index) score++;
    });
    const elapsedSec = (Date.now() - Date.parse(attempt.started_at)) / 1000;
    // Server-checked timer: 30s grace; beyond that the attempt is still
    // scored but flagged timed_out (documented in the response).
    const timedOut = elapsedSec > exam.duration_min * 60 + 30;
    const percent = questions.length ? Math.round(score * 1000 / questions.length) / 10 : 0;
    run(`UPDATE mcq_attempts SET submitted_at=?, answers=?, score=?, total=?,
        percent=?, timed_out=? WHERE id=?`, new Date().toISOString(),
      JSON.stringify(answers.map((a) => Math.trunc(num(a) ?? -1))),
      score, questions.length, percent, timedOut ? 1 : 0, attempt.id);
    return ok({ score, total: questions.length, percent, timed_out: timedOut,
      elapsed_sec: Math.round(elapsedSec),
      note: timedOut
        ? 'সময় শেষের পর জমা হয়েছে (৩০ সেকেন্ড ছাড়সহ) — নম্বর দেওয়া হয়েছে, তবে timed_out হিসেবে চিহ্নিত'
        : 'সময়ের মধ্যে জমা হয়েছে' });
  }
  if (seg[0] === 'mcq' && seg[1] === 'exams' && seg[3] === 'leaderboard' && method === 'GET') {
    const exam = idAt(2) && one('SELECT * FROM mcq_exams WHERE id=?', idAt(2));
    if (!exam) return fail(404, 'পরীক্ষা পাওয়া যায়নি');
    const rows = q(`SELECT a.*, u.name FROM mcq_attempts a
        JOIN users u ON u.id=a.user_id
      WHERE a.exam_id=? AND a.submitted_at<>'' ORDER BY a.percent DESC, a.id ASC`, exam.id);
    const best = new Map();
    for (const row of rows) if (!best.has(row.user_id)) best.set(row.user_id, row);
    const leaderboard = [...best.values()].slice(0, 50).map((row) => ({
      user_id: row.user_id, name: row.name, score: row.score, total: row.total,
      percent: row.percent, timed_out: !!row.timed_out }));
    return ok({ exam: examOut(exam), leaderboard });
  }

  // ================= ৭. টুর্নামেন্ট (tournaments) =================
  const tournamentOut = (t) => ({ id: t.id, creator_id: t.creator_id,
    creator_name: userName(t.creator_id), name: t.name, sport: t.sport,
    teams_count: one('SELECT COUNT(*) c FROM tournament_teams WHERE tournament_id=?', t.id).c,
    created_at: t.created_at });
  const fixtureOut = (f) => ({ id: f.id, tournament_id: f.tournament_id,
    home_team_id: f.home_team_id, away_team_id: f.away_team_id,
    home_team: one('SELECT name FROM tournament_teams WHERE id=?', f.home_team_id)?.name || '',
    away_team: one('SELECT name FROM tournament_teams WHERE id=?', f.away_team_id)?.name || '',
    date: f.date, home_score: f.home_score, away_score: f.away_score,
    status: f.status, created_at: f.created_at });
  const pointsTable = (tournamentId) => {
    const teams = q('SELECT * FROM tournament_teams WHERE tournament_id=? ORDER BY id',
      tournamentId);
    const rows = new Map(teams.map((t) => [t.id, { team_id: t.id, team: t.name,
      team_name: t.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0,
      gd: 0, points: 0 }]));
    for (const f of q(`SELECT * FROM tournament_fixtures WHERE tournament_id=?
        AND home_score IS NOT NULL AND away_score IS NOT NULL`, tournamentId)) {
      const home = rows.get(f.home_team_id), away = rows.get(f.away_team_id);
      if (!home || !away) continue;
      home.played++; away.played++;
      home.gf += f.home_score; home.ga += f.away_score;
      away.gf += f.away_score; away.ga += f.home_score;
      if (f.home_score > f.away_score) { home.won++; away.lost++; home.points += 3; }
      else if (f.home_score < f.away_score) { away.won++; home.lost++; away.points += 3; }
      else { home.drawn++; away.drawn++; home.points++; away.points++; }
    }
    return [...rows.values()]
      .map((r) => ({ ...r, gd: r.gf - r.ga }))
      .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf
        || a.team.localeCompare(b.team));
  };
  if (seg[0] === 'tournaments' && !seg[1] && method === 'GET') {
    return ok({ tournaments: q('SELECT * FROM tournaments ORDER BY id DESC LIMIT 200')
      .map(tournamentOut) });
  }
  if (seg[0] === 'tournaments' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 300);
    if (!name) return fail(400, 'টুর্নামেন্টের নাম দিন');
    const r = run('INSERT INTO tournaments(creator_id,name,sport) VALUES(?,?,?)',
      me.id, name, S(body.sport, 80));
    return ok({ tournament: tournamentOut(one('SELECT * FROM tournaments WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'tournaments' && seg[1] === 'fixtures' && seg[3] === 'result' && method === 'POST') {
    if (needAuth()) return true;
    const f = idAt(2) && one('SELECT * FROM tournament_fixtures WHERE id=?', idAt(2));
    if (!f) return fail(404, 'ম্যাচ পাওয়া যায়নি');
    const t = one('SELECT * FROM tournaments WHERE id=?', f.tournament_id);
    if (!t || t.creator_id !== me.id)
      return fail(403, 'শুধু টুর্নামেন্টের আয়োজক ফল দিতে পারবেন');
    const hs = Math.trunc(num(body.home_score) ?? NaN);
    const as = Math.trunc(num(body.away_score) ?? NaN);
    if (!(hs >= 0) || !(as >= 0)) return fail(400, 'দুই দলের স্কোর সংখ্যায় দিন');
    run(`UPDATE tournament_fixtures SET home_score=?, away_score=?, status='finished',
        updated_at=datetime('now') WHERE id=?`, hs, as, f.id);
    return ok({ fixture: fixtureOut(one('SELECT * FROM tournament_fixtures WHERE id=?', f.id)),
      table: pointsTable(t.id) });
  }
  if (seg[0] === 'tournaments' && seg[1] && !seg[2] && method === 'GET') {
    const t = idAt(1) && one('SELECT * FROM tournaments WHERE id=?', idAt(1));
    if (!t) return fail(404, 'টুর্নামেন্ট পাওয়া যায়নি');
    return ok({ tournament: tournamentOut(t),
      teams: q('SELECT * FROM tournament_teams WHERE tournament_id=? ORDER BY id', t.id),
      fixtures: q('SELECT * FROM tournament_fixtures WHERE tournament_id=? ORDER BY date, id',
        t.id).map(fixtureOut),
      table: pointsTable(t.id) });
  }
  if (seg[0] === 'tournaments' && seg[2] === 'teams' && method === 'POST') {
    if (needAuth()) return true;
    const t = idAt(1) && one('SELECT * FROM tournaments WHERE id=?', idAt(1));
    if (!t) return fail(404, 'টুর্নামেন্ট পাওয়া যায়নি');
    if (t.creator_id !== me.id) return fail(403, 'শুধু আয়োজক দল যোগ করতে পারবেন');
    const name = S(body.name, 200);
    if (!name) return fail(400, 'দলের নাম দিন');
    const r = run('INSERT INTO tournament_teams(tournament_id,name) VALUES(?,?)', t.id, name);
    return ok({ team: one('SELECT * FROM tournament_teams WHERE id=?',
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'tournaments' && seg[2] === 'fixtures' && method === 'POST') {
    if (needAuth()) return true;
    const t = idAt(1) && one('SELECT * FROM tournaments WHERE id=?', idAt(1));
    if (!t) return fail(404, 'টুর্নামেন্ট পাওয়া যায়নি');
    if (t.creator_id !== me.id) return fail(403, 'শুধু আয়োজক ম্যাচ ঠিক করতে পারবেন');
    const home = one('SELECT * FROM tournament_teams WHERE id=? AND tournament_id=?',
      Number(body.home_team_id), t.id);
    const away = one('SELECT * FROM tournament_teams WHERE id=? AND tournament_id=?',
      Number(body.away_team_id), t.id);
    if (!home || !away) return fail(400, 'দুই দলই এই টুর্নামেন্টের হতে হবে');
    if (home.id === away.id) return fail(400, 'একই দলের সঙ্গে ম্যাচ হয় না');
    const r = run(`INSERT INTO tournament_fixtures(tournament_id,home_team_id,away_team_id,date)
      VALUES(?,?,?,?)`, t.id, home.id, away.id, S(body.date, 40));
    return ok({ fixture: fixtureOut(one('SELECT * FROM tournament_fixtures WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }

  // ================= ৮. বোর্ড গেম: দাবা ও লুডো (board games) =================
  const gameOut = (g) => {
    const state = parseJson(g.state, {});
    return { id: g.id, kind: g.kind, creator_id: g.creator_id,
      creator_name: userName(g.creator_id), opponent_id: g.opponent_id,
      opponent_name: g.vs_computer ? 'কম্পিউটার' : userName(g.opponent_id),
      vs_computer: !!g.vs_computer, state, status: g.status,
      winner_id: g.winner_id, turn_user_id: g.turn_user_id,
      my_color: me ? (g.creator_id === me.id ? 'white'
        : (g.opponent_id === me.id ? 'black' : null)) : null,
      created_at: g.created_at, updated_at: g.updated_at };
  };
  const gameParticipant = (g) => me && (g.creator_id === me.id || g.opponent_id === me.id);
  const saveGame = (g, state) => {
    const finished = g.kind === 'chess' ? !!state.result : !!state.winner;
    let winnerId = null, turnUserId = null;
    if (finished) {
      if (state.winner === 'white') winnerId = g.creator_id;
      else if (state.winner === 'black') winnerId = g.vs_computer ? null : g.opponent_id;
    } else {
      turnUserId = state.turn === 'white' ? g.creator_id
        : (g.vs_computer ? null : g.opponent_id);
    }
    run(`UPDATE board_games SET state=?, status=?, winner_id=?, turn_user_id=?,
        updated_at=datetime('now') WHERE id=?`, JSON.stringify(state),
      finished ? 'finished' : 'active', winnerId, turnUserId, g.id);
    return one('SELECT * FROM board_games WHERE id=?', g.id);
  };
  if (seg[0] === 'board-games' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['chess', 'ludo'].includes(body.kind))
      return fail(400, 'খেলা বেছে নিন: chess (দাবা) বা ludo (লুডো)');
    let opponentId = null;
    if (body.opponent_id) {
      opponentId = Number(body.opponent_id);
      if (opponentId === me.id) return fail(400, 'নিজের সঙ্গে খেলা যায় না — কম্পিউটারের সঙ্গে খেলুন');
      if (!one('SELECT id FROM users WHERE id=?', opponentId))
        return fail(404, 'প্রতিপক্ষ পাওয়া যায়নি');
    }
    const state = body.kind === 'chess' ? CHESS_START() : LUDO_START();
    const r = run(`INSERT INTO board_games(kind,creator_id,opponent_id,vs_computer,state,turn_user_id)
      VALUES(?,?,?,?,?,?)`, body.kind, me.id, opponentId, opponentId ? 0 : 1,
      JSON.stringify(state), me.id);
    const game = one('SELECT * FROM board_games WHERE id=?', Number(r.lastInsertRowid));
    if (opponentId) notify(opponentId, me.id, 'board_game',
      `${me.name} আপনাকে ${body.kind === 'chess' ? 'দাবা' : 'লুডো'} খেলায় ডেকেছেন`, game.id);
    return ok({ game: gameOut(game) }, 201);
  }
  if (seg[0] === 'board-games' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const games = q(`SELECT * FROM board_games WHERE creator_id=? OR opponent_id=?
      ORDER BY updated_at DESC, id DESC LIMIT 100`, me.id, me.id).map(gameOut);
    return ok({ games });
  }
  if (seg[0] === 'board-games' && seg[1] && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const g = idAt(1) && one('SELECT * FROM board_games WHERE id=?', idAt(1));
    if (!g) return fail(404, 'খেলা পাওয়া যায়নি');
    if (!gameParticipant(g)) return fail(403, 'এই খেলা শুধু দুই খেলোয়াড় দেখতে পারবেন');
    return ok({ game: gameOut(g) });
  }
  if (seg[0] === 'board-games' && seg[2] === 'move' && method === 'POST') {
    if (needAuth()) return true;
    const g = idAt(1) && one('SELECT * FROM board_games WHERE id=?', idAt(1));
    if (!g) return fail(404, 'খেলা পাওয়া যায়নি');
    if (!gameParticipant(g)) return fail(403, 'আপনি এই খেলার খেলোয়াড় নন');
    if (g.status !== 'active') return fail(400, 'খেলা শেষ হয়ে গেছে');
    const state = parseJson(g.state, {});
    const myColor = g.creator_id === me.id ? 'white' : 'black';
    if (state.turn !== myColor) return fail(400, 'এখন প্রতিপক্ষের চাল');
    if (g.kind === 'chess') {
      const from = sqIdx(S(body.from, 2).toLowerCase());
      const to = sqIdx(S(body.to, 2).toLowerCase());
      if (from === null || to === null)
        return fail(400, 'ঘর লিখুন এভাবে: from e2, to e4');
      const promotion = S(body.promotion, 1).toLowerCase();
      const legal = chessLegalMoves(state, myColor);
      const mv = legal.find((m) => m.from === from && m.to === to
        && (!m.promotion || m.promotion === (promotion || 'q')));
      if (!mv) return fail(400, 'এই চাল বৈধ নয়');
      let next = chessSettle(chessApply(state, mv));
      let computerMove = null;
      if (g.vs_computer && !next.result) {
        const before = next.history.length;
        next = chessComputerMove(next);
        computerMove = next.history[before] || null;
      }
      const saved = saveGame(g, next);
      if (!g.vs_computer && g.opponent_id)
        notify(g.opponent_id === me.id ? g.creator_id : g.opponent_id, me.id,
          'board_game', `${me.name} দাবায় চাল দিয়েছেন — এখন আপনার চাল`, g.id);
      return ok({ game: gameOut(saved), computer_move: computerMove });
    }
    // ludo: server rolls the dice
    const token = Math.trunc(num(body.token) ?? NaN);
    if (!(token >= 0 && token <= 3)) return fail(400, 'কোন গুটি চালবেন বেছে নিন (0–3)');
    const dice = 1 + Math.floor(Math.random() * 6);
    const result = ludoApply(state, myColor, token, dice);
    if (g.vs_computer && !state.winner && state.turn === 'black')
      ludoComputerTurn(state);
    const saved = saveGame(g, state);
    if (!g.vs_computer && state.turn !== myColor)
      notify(g.opponent_id === me.id ? g.creator_id : g.opponent_id, me.id,
        'board_game', `${me.name} লুডোতে চাল দিয়েছেন — এখন আপনার চাল`, g.id);
    return ok({ game: gameOut(saved), dice, moved: result.moved,
      captured: result.captured });
  }

  // ================= ৯. ওয়াচ পার্টি (watch party) =================
  const roomOut = (room) => {
    const members = q(`SELECT m.user_id, u.name FROM watch_room_members m
        JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY m.joined_at`, room.id);
    const chat = q(`SELECT c.id, c.user_id, u.name, c.text, c.created_at
        FROM watch_room_chat c JOIN users u ON u.id=c.user_id
      WHERE c.room_id=? ORDER BY c.id DESC LIMIT 100`, room.id).reverse();
    return { id: room.id, host_id: room.host_id, host_name: userName(room.host_id),
      title: room.title, video_url: room.video_url, post_id: room.post_id,
      state: { playing: !!room.playing, position: room.position,
        updated_at: room.updated_at },
      members, members_count: members.length, chat,
      is_host: !!me && room.host_id === me.id, created_at: room.created_at };
  };
  if (seg[0] === 'watch-party' && !seg[1] && method === 'GET') {
    const rooms = q('SELECT * FROM watch_rooms ORDER BY id DESC LIMIT 100').map(roomOut);
    const videos = q(`SELECT p.id, p.title, p.headline, p.body, p.media_url,
        p.type, u.name author_name, p.created_at
      FROM posts p JOIN users u ON u.id=p.author_id
      WHERE p.type IN ('video','reel') AND p.status='active'
        AND p.publish_state='published' AND p.media_url<>''
      ORDER BY p.id DESC LIMIT 30`)
      .map((p) => ({ id: p.id, title: p.title || p.headline || S(p.body, 80),
        media_url: p.media_url, author_name: p.author_name, type: p.type,
        created_at: p.created_at }));
    return ok({ rooms, videos });
  }
  if (seg[0] === 'watch-party' && seg[1] === 'rooms' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'রুমের নাম দিন');
    let videoUrl = S(body.video_url, 2000), postId = null;
    if (body.post_id) {
      const post = one(`SELECT * FROM posts WHERE id=? AND status='active'
        AND publish_state='published'`, Number(body.post_id));
      if (!post) return fail(404, 'ভিডিও পোস্ট পাওয়া যায়নি');
      postId = post.id;
      if (!videoUrl) videoUrl = post.media_url || '';
    }
    if (!videoUrl) return fail(400, 'ভিডিওর লিংক দিন বা একটি ভিডিও পোস্ট বেছে নিন');
    const r = run('INSERT INTO watch_rooms(host_id,title,video_url,post_id) VALUES(?,?,?,?)',
      me.id, title, videoUrl, postId);
    const roomId = Number(r.lastInsertRowid);
    run('INSERT OR IGNORE INTO watch_room_members(room_id,user_id) VALUES(?,?)', roomId, me.id);
    return ok({ room: roomOut(one('SELECT * FROM watch_rooms WHERE id=?', roomId)) }, 201);
  }
  if (seg[0] === 'watch-party' && seg[1] === 'rooms' && seg[3] === 'join' && method === 'POST') {
    if (needAuth()) return true;
    const room = idAt(2) && one('SELECT * FROM watch_rooms WHERE id=?', idAt(2));
    if (!room) return fail(404, 'রুম পাওয়া যায়নি');
    run('INSERT OR IGNORE INTO watch_room_members(room_id,user_id) VALUES(?,?)', room.id, me.id);
    return ok({ room: roomOut(room) });
  }
  if (seg[0] === 'watch-party' && seg[1] === 'rooms' && seg[2] && !seg[3] && method === 'GET') {
    if (needAuth()) return true;
    const room = idAt(2) && one('SELECT * FROM watch_rooms WHERE id=?', idAt(2));
    if (!room) return fail(404, 'রুম পাওয়া যায়নি');
    // opening the room joins it (presence), like sitting down to watch
    run('INSERT OR IGNORE INTO watch_room_members(room_id,user_id) VALUES(?,?)', room.id, me.id);
    return ok({ room: roomOut(room) });
  }
  if (seg[0] === 'watch-party' && seg[1] === 'rooms' && seg[3] === 'control' && method === 'POST') {
    if (needAuth()) return true;
    const room = idAt(2) && one('SELECT * FROM watch_rooms WHERE id=?', idAt(2));
    if (!room) return fail(404, 'রুম পাওয়া যায়নি');
    if (room.host_id !== me.id)
      return fail(403, 'শুধু রুমের হোস্ট ভিডিও চালু/বন্ধ করতে পারবেন');
    if (!['play', 'pause', 'seek'].includes(body.action))
      return fail(400, 'কাজ বেছে নিন: play, pause বা seek');
    const positionIn = num(body.position);
    if (Number.isNaN(positionIn) || (positionIn !== null && positionIn < 0))
      return fail(400, 'অবস্থান সেকেন্ডে দিন');
    const position = positionIn === null ? room.position : positionIn;
    const playing = body.action === 'play' ? 1
      : body.action === 'pause' ? 0 : room.playing;
    run(`UPDATE watch_rooms SET playing=?, position=?, updated_at=datetime('now')
      WHERE id=?`, playing, position, room.id);
    const updated = one('SELECT * FROM watch_rooms WHERE id=?', room.id);
    const payload = { room_id: room.id, action: body.action,
      playing: !!playing, position, updated_at: updated.updated_at };
    for (const m of q('SELECT user_id FROM watch_room_members WHERE room_id=?', room.id))
      if (m.user_id !== me.id) pushEvent(m.user_id, 'watch-party', payload);
    return ok({ room: roomOut(updated), state: payload });
  }
  if (seg[0] === 'watch-party' && seg[1] === 'rooms' && seg[3] === 'chat' && method === 'POST') {
    if (needAuth()) return true;
    const room = idAt(2) && one('SELECT * FROM watch_rooms WHERE id=?', idAt(2));
    if (!room) return fail(404, 'রুম পাওয়া যায়নি');
    const text = S(body.text, 1000);
    if (!text) return fail(400, 'বার্তা লিখুন');
    run('INSERT OR IGNORE INTO watch_room_members(room_id,user_id) VALUES(?,?)', room.id, me.id);
    const r = run('INSERT INTO watch_room_chat(room_id,user_id,text) VALUES(?,?,?)',
      room.id, me.id, text);
    const message = { id: Number(r.lastInsertRowid), room_id: room.id,
      user_id: me.id, name: me.name, text, created_at: new Date().toISOString() };
    for (const m of q('SELECT user_id FROM watch_room_members WHERE room_id=?', room.id))
      if (m.user_id !== me.id) pushEvent(m.user_id, 'watch-party',
        { room_id: room.id, chat: message });
    return ok({ message, room: roomOut(room) }, 201);
  }

  // ================= ১০. নিমন্ত্রণ (invitations + public RSVP) =================
  const invitationOut = (inv, { withGuests = false } = {}) => {
    const agg = one(`SELECT COUNT(*) rsvp_count,
        COALESCE(SUM(attending),0) attending_count,
        COALESCE(SUM(CASE WHEN attending=1 THEN guests END),0) guests_total
      FROM invitation_rsvps WHERE invitation_id=?`, inv.id);
    const out = { id: inv.id, code: inv.code, kind: inv.kind, title: inv.title,
      host_names: inv.host_names, date: inv.date, venue: inv.venue,
      details: inv.details, template: inv.template,
      owner_name: userName(inv.owner_id), created_at: inv.created_at,
      rsvp_count: agg.rsvp_count, attending_count: agg.attending_count,
      guests_total: agg.guests_total };
    if (withGuests) out.guests = q(
      'SELECT * FROM invitation_rsvps WHERE invitation_id=? ORDER BY id DESC', inv.id);
    return out;
  };
  if (seg[0] === 'invitations' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['wedding', 'occasion'].includes(body.kind))
      return fail(400, 'ধরন বেছে নিন: wedding (বিয়ে) বা occasion (অনুষ্ঠান)');
    const title = S(body.title, 300);
    if (!title) return fail(400, 'নিমন্ত্রণের শিরোনাম দিন');
    const r = run(`INSERT INTO invitations(owner_id,code,kind,title,host_names,date,venue,details,template)
      VALUES(?,?,?,?,?,?,?,?,?)`, me.id,
      uniqueCode('invitations', 'code', 'INV-', 8), body.kind, title,
      S(body.host_names, 500), S(body.date, 60), S(body.venue, 500),
      S(body.details, 5000), S(body.template, 80));
    return ok({ invitation: invitationOut(one('SELECT * FROM invitations WHERE id=?',
      Number(r.lastInsertRowid)), { withGuests: true }) }, 201);
  }
  if (seg[0] === 'invitations' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const invitations = q('SELECT * FROM invitations WHERE owner_id=? ORDER BY id DESC',
      me.id).map((inv) => invitationOut(inv, { withGuests: true }));
    return ok({ invitations });
  }
  if (seg[0] === 'invitations' && seg[1] === 'code' && seg[2] && !seg[3] && method === 'GET') {
    const inv = one('SELECT * FROM invitations WHERE code=?',
      decodeURIComponent(seg[2]).toUpperCase());
    if (!inv) return fail(404, 'নিমন্ত্রণ পাওয়া যায়নি');
    return ok({ invitation: invitationOut(inv) });
  }
  if (seg[0] === 'invitations' && seg[1] === 'code' && seg[3] === 'rsvp' && method === 'POST') {
    if (rateLimited(ip, 'invitation-rsvp', 30, 60_000))
      return fail(429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন');
    const inv = one('SELECT * FROM invitations WHERE code=?',
      decodeURIComponent(seg[2] || '').toUpperCase());
    if (!inv) return fail(404, 'নিমন্ত্রণ পাওয়া যায়নি');
    const name = S(body.name, 200);
    if (!name) return fail(400, 'আপনার নাম দিন');
    const attending = body.attending === true || body.attending === 1
      || body.attending === 'true' || body.attending === '1';
    let guests = Math.trunc(num(body.guests) ?? 0);
    if (Number.isNaN(guests) || guests < 0) guests = 0;
    guests = attending ? Math.min(guests, 20) : 0;
    const r = run(`INSERT INTO invitation_rsvps(invitation_id,name,attending,guests,phone)
      VALUES(?,?,?,?,?)`, inv.id, name, attending ? 1 : 0, guests, S(body.phone, 40));
    notify(inv.owner_id, me ? me.id : null, 'invitation_rsvp',
      `${name} নিমন্ত্রণে উত্তর দিয়েছেন: ${attending ? 'আসবেন' : 'আসতে পারবেন না'}`, inv.id);
    return ok({ rsvp: one('SELECT * FROM invitation_rsvps WHERE id=?',
      Number(r.lastInsertRowid)), invitation: invitationOut(inv) }, 201);
  }

  // ================= ১১. সার্টিফিকেট (certificates) =================
  const certificateOut = (c) => ({ id: c.id, verify_code: c.verify_code,
    recipient: c.recipient, course: c.course, date: c.date, issuer: c.issuer,
    owner_name: userName(c.owner_id), created_at: c.created_at });
  if (seg[0] === 'certificates' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const recipient = S(body.recipient, 300);
    if (!recipient) return fail(400, 'যাঁকে সার্টিফিকেট দেওয়া হচ্ছে তাঁর নাম দিন');
    const r = run(`INSERT INTO certificates(owner_id,verify_code,recipient,course,date,issuer)
      VALUES(?,?,?,?,?,?)`, me.id,
      uniqueCode('certificates', 'verify_code', 'CERT-', 10), recipient,
      S(body.course, 300), S(body.date, 60) || dhakaToday(), S(body.issuer, 300));
    return ok({ certificate: certificateOut(one('SELECT * FROM certificates WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'certificates' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ certificates: q(
      'SELECT * FROM certificates WHERE owner_id=? ORDER BY id DESC', me.id)
      .map(certificateOut) });
  }
  if (seg[0] === 'certificates' && seg[1] === 'verify' && seg[2] && method === 'GET') {
    const cert = one('SELECT * FROM certificates WHERE verify_code=?',
      decodeURIComponent(seg[2]).toUpperCase());
    return ok({ valid: !!cert, certificate: cert ? certificateOut(cert) : null,
      note: cert ? 'এই কোডের সার্টিফিকেট আমাদের রেকর্ডে আছে'
        : 'এই কোডে কোনো সার্টিফিকেট পাওয়া যায়নি' });
  }

  // ================= ১২. স্বাস্থ্য: ওষুধ ও টিকা (health9) =================
  if (seg[0] === 'health9' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const medicines = q('SELECT * FROM health_medicines WHERE user_id=? ORDER BY id DESC',
      me.id);
    const children = q('SELECT * FROM health_children WHERE user_id=? ORDER BY id DESC', me.id);
    const today = dhakaToday();
    const vaccinations = q(`SELECT v.*, c.name child_name FROM health_vaccinations v
        JOIN health_children c ON c.id=v.child_id
      WHERE v.user_id=? ORDER BY v.due_date, v.id`, me.id)
      .map((v) => ({ ...v, done: !!v.done,
        overdue: !v.done && v.due_date < today,
        days_left: daysBetween(today, v.due_date) }));
    return ok({ medicines, children, vaccinations,
      epi_schedule: EPI_SCHEDULE, note: EPI_NOTE });
  }
  if (seg[0] === 'health9' && seg[1] === 'medicines' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 300);
    if (!name) return fail(400, 'ওষুধের নাম দিন');
    const times = Array.isArray(body.times)
      ? body.times.map((t) => S(t, 20)).filter(Boolean).join(', ')
      : S(body.times, 300);
    const r = run('INSERT INTO health_medicines(user_id,name,dose,times,note) VALUES(?,?,?,?,?)',
      me.id, name, S(body.dose, 200), times, S(body.note, 2000));
    return ok({ medicine: one('SELECT * FROM health_medicines WHERE id=?',
      Number(r.lastInsertRowid)),
      note: 'এটি শুধু মনে করিয়ে দেওয়ার তালিকা — ওষুধের মাত্রা ডাক্তারের পরামর্শ অনুযায়ী নিন' }, 201);
  }
  if (seg[0] === 'health9' && seg[1] === 'medicines' && seg[3] === 'taken' && method === 'POST') {
    if (needAuth()) return true;
    const med = idAt(2) && one('SELECT * FROM health_medicines WHERE id=?', idAt(2));
    if (!med) return fail(404, 'ওষুধ পাওয়া যায়নি');
    if (med.user_id !== me.id) return fail(403, 'শুধু নিজের ওষুধের তালিকা বদলানো যাবে');
    run(`UPDATE health_medicines SET last_taken_at=datetime('now'),
        taken_count=taken_count+1, updated_at=datetime('now') WHERE id=?`, med.id);
    return ok({ medicine: one('SELECT * FROM health_medicines WHERE id=?', med.id) });
  }
  if (seg[0] === 'health9' && seg[1] === 'children' && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 200), birthdate = S(body.birthdate, 10);
    if (!name) return fail(400, 'শিশুর নাম দিন');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate) || Number.isNaN(Date.parse(birthdate)))
      return fail(400, 'জন্মতারিখ দিন (যেমন 2026-01-15)');
    let childId;
    db.exec('BEGIN');
    try {
      const r = run('INSERT INTO health_children(user_id,name,birthdate) VALUES(?,?,?)',
        me.id, name, birthdate);
      childId = Number(r.lastInsertRowid);
      for (const item of EPI_SCHEDULE)
        run(`INSERT INTO health_vaccinations(child_id,user_id,name,age_label,days,due_date)
          VALUES(?,?,?,?,?,?)`, childId, me.id, item.name, item.age_label,
          item.days, addDays(birthdate, item.days));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    const schedule = q('SELECT * FROM health_vaccinations WHERE child_id=? ORDER BY due_date, id',
      childId).map((v) => ({ ...v, done: !!v.done }));
    return ok({ child: one('SELECT * FROM health_children WHERE id=?', childId),
      schedule, vaccinations: schedule, note: EPI_NOTE }, 201);
  }
  if (seg[0] === 'health9' && seg[1] === 'vaccinations' && seg[3] === 'done' && method === 'POST') {
    if (needAuth()) return true;
    const v = idAt(2) && one('SELECT * FROM health_vaccinations WHERE id=?', idAt(2));
    if (!v) return fail(404, 'টিকা পাওয়া যায়নি');
    if (v.user_id !== me.id) return fail(403, 'শুধু নিজের শিশুর টিকার তথ্য বদলানো যাবে');
    run(`UPDATE health_vaccinations SET done=1, done_at=datetime('now') WHERE id=?`, v.id);
    const updated = one('SELECT * FROM health_vaccinations WHERE id=?', v.id);
    return ok({ vaccination: { ...updated, done: !!updated.done }, note: EPI_NOTE });
  }

  // ================= ১৩. ব্যক্তিগত ভল্ট (vault, owner-only) =================
  const vaultMeta = (f) => ({ id: f.id, title: f.title, category: f.category,
    expiry_date: f.expiry_date, file_name: f.file_name, mime: f.mime,
    size: f.size, created_at: f.created_at,
    days_left: /^\d{4}-\d{2}-\d{2}$/.test(f.expiry_date || '')
      ? daysBetween(dhakaToday(), f.expiry_date) : null });
  if (seg[0] === 'vault' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'নথির শিরোনাম দিন');
    const dataUrl = String(body.data_url || '');
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) return fail(400, 'ফাইল আপলোড করুন (PDF, ছবি বা টেক্সট)');
    const mime = match[1].toLowerCase();
    if (!(mime === 'application/pdf' || mime.startsWith('image/')
      || mime.startsWith('text/')))
      return fail(400, 'শুধু PDF, ছবি বা টেক্সট ফাইল রাখা যাবে');
    const b64 = match[2];
    const size = Math.floor(b64.length * 3 / 4)
      - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
    if (size > 5 * 1024 * 1024) return fail(400, 'ফাইল সর্বোচ্চ ৫ MB হতে পারবে');
    const r = run(`INSERT INTO vault_files(owner_id,title,category,expiry_date,file_name,mime,size,data_url)
      VALUES(?,?,?,?,?,?,?,?)`, me.id, title, S(body.category, 80),
      S(body.expiry_date, 20), S(body.file_name, 300), mime, size, dataUrl);
    return ok({ file: vaultMeta(one('SELECT * FROM vault_files WHERE id=?',
      Number(r.lastInsertRowid))),
      note: 'এই ফাইল শুধু আপনিই দেখতে পারবেন' }, 201);
  }
  if (seg[0] === 'vault' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const files = q(`SELECT id,owner_id,title,category,expiry_date,file_name,mime,size,created_at
      FROM vault_files WHERE owner_id=? ORDER BY id DESC`, me.id).map(vaultMeta);
    const expiring_soon = files.filter((f) => f.days_left !== null && f.days_left <= 30);
    return ok({ files, expiring_soon, note: 'ভল্টের ফাইল শুধু আপনিই দেখতে পারবেন' });
  }
  if (seg[0] === 'vault' && seg[2] === 'file' && method === 'GET') {
    if (needAuth()) return true;
    const f = idAt(1) && one('SELECT * FROM vault_files WHERE id=?', idAt(1));
    if (!f) return fail(404, 'ফাইল পাওয়া যায়নি');
    if (f.owner_id !== me.id)
      return fail(403, 'এই ফাইল শুধু মালিক দেখতে পারবেন');
    return ok({ file: vaultMeta(f), file_name: f.file_name, data_url: f.data_url });
  }
  if (seg[0] === 'vault' && seg[2] === 'delete' && method === 'POST') {
    if (needAuth()) return true;
    const f = idAt(1) && one('SELECT * FROM vault_files WHERE id=?', idAt(1));
    if (!f) return fail(404, 'ফাইল পাওয়া যায়নি');
    if (f.owner_id !== me.id) return fail(403, 'শুধু নিজের ফাইল মোছা যাবে');
    run('DELETE FROM vault_files WHERE id=?', f.id);
    return ok({ ok: true });
  }

  // ================= ১৪. কৃষি পরামর্শ (agri advice) =================
  const agriQuestionOut = (row) => ({ id: row.id, author_id: row.author_id,
    author_name: userName(row.author_id), title: row.title, body: row.body,
    cat: row.cat, created_at: row.created_at,
    answers: q(`SELECT a.*, u.name author_name FROM agri_answers a
        JOIN users u ON u.id=a.author_id
      WHERE a.question_id=? ORDER BY a.id`, row.id) });
  if (seg[0] === 'agri-advice' && !seg[1] && method === 'GET') {
    const questions = q('SELECT * FROM agri_questions ORDER BY id DESC LIMIT 100')
      .map(agriQuestionOut);
    return ok({ guides: AGRI_GUIDES.map((g) => ({ ...g,
        source: 'সাধারণ নির্দেশনা (নিজস্ব লেখা)' })),
      questions, disclaimer: AGRI_DISCLAIMER });
  }
  if (seg[0] === 'agri-advice' && seg[1] === 'questions' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const title = S(body.title, 300);
    if (!title) return fail(400, 'প্রশ্নের শিরোনাম দিন');
    const r = run('INSERT INTO agri_questions(author_id,title,body,cat) VALUES(?,?,?,?)',
      me.id, title, S(body.body, 10000), S(body.cat, 80));
    return ok({ question: agriQuestionOut(one('SELECT * FROM agri_questions WHERE id=?',
      Number(r.lastInsertRowid))),
      note: 'আলোচনা ফোরামেও প্রশ্ন করা যায় — ' + AGRI_DISCLAIMER }, 201);
  }
  if (seg[0] === 'agri-advice' && seg[1] === 'questions' && seg[3] === 'answers' && method === 'POST') {
    if (needAuth()) return true;
    const question = idAt(2) && one('SELECT * FROM agri_questions WHERE id=?', idAt(2));
    if (!question) return fail(404, 'প্রশ্ন পাওয়া যায়নি');
    const text = S(body.body, 10000);
    if (!text) return fail(400, 'উত্তর লিখুন');
    const r = run('INSERT INTO agri_answers(question_id,author_id,body) VALUES(?,?,?)',
      question.id, me.id, text);
    notify(question.author_id, me.id, 'agri_answer',
      `${me.name} আপনার কৃষি প্রশ্নে উত্তর দিয়েছেন: ${question.title}`, question.id);
    return ok({ answer: { ...one('SELECT * FROM agri_answers WHERE id=?',
        Number(r.lastInsertRowid)), author_name: me.name },
      question: agriQuestionOut(question), disclaimer: AGRI_DISCLAIMER }, 201);
  }

  // ================= ১৫. বাজার ও সোনা (market9) =================
  if (seg[0] === 'market9' && !seg[1] && method === 'GET') {
    const rows = q(`SELECT item, market, price, unit, date, source
      FROM agri_prices ORDER BY date ASC, id ASC LIMIT 2000`);
    const series = {};
    for (const row of rows) {
      if (!series[row.item]) series[row.item] = { item: row.item, unit: row.unit,
        points: [] };
      series[row.item].points.push({ date: row.date, price: row.price,
        market: row.market, source: row.source });
    }
    const gold = q(`SELECT g.*, u.name entered_by_name FROM gold_prices g
        JOIN users u ON u.id=g.entered_by ORDER BY g.date DESC, g.id DESC LIMIT 60`)
      .map((g) => ({ id: g.id, price_per_bhori: g.price_per_bhori, date: g.date,
        source: g.source, entered_by_name: g.entered_by_name,
        manual: true, label: 'ম্যানুয়াল এন্ট্রি (অ্যাডমিনের দেওয়া)',
        created_at: g.created_at }));
    return ok({ series, series_list: Object.values(series),
      gold, gold_latest: gold[0] || null,
      gold_links: [
        { label: 'বাংলাদেশ জুয়েলার্স অ্যাসোসিয়েশন (বাইরের লিংক) — যাচাই করে নিন',
          url: 'https://www.bajus.org/' },
        { label: 'বাংলাদেশ ব্যাংক (অফিসিয়াল বাইরের লিংক)', url: 'https://www.bb.org.bd/' },
      ],
      note: gold.length
        ? 'সোনার দাম অ্যাডমিনের ম্যানুয়াল এন্ট্রি — কেনাবেচার আগে দোকানে যাচাই করুন'
        : 'সোনার দাম এখনো দেওয়া হয়নি — বাইরের লিংকে যাচাই করুন (বানানো দাম দেখানো হয় না)' });
  }
  if (seg[0] === 'market9' && seg[1] === 'gold' && method === 'POST') {
    if (staffOnly()) return true;
    const price = num(body.price_per_bhori);
    if (Number.isNaN(price) || price === null || price <= 0)
      return fail(400, 'ভরিপ্রতি দাম সংখ্যায় দিন');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(S(body.date, 10)) ? S(body.date, 10) : dhakaToday();
    const r = run('INSERT INTO gold_prices(entered_by,price_per_bhori,date,source) VALUES(?,?,?,?)',
      me.id, round2(price), date, S(body.source, 300) || 'ম্যানুয়াল এন্ট্রি');
    audit(me.id, 'gold_price_entry', String(Number(r.lastInsertRowid)));
    const entry = one('SELECT * FROM gold_prices WHERE id=?', Number(r.lastInsertRowid));
    return ok({ gold: { ...entry, manual: true,
      label: 'ম্যানুয়াল এন্ট্রি (অ্যাডমিনের দেওয়া)' } }, 201);
  }
  if (seg[0] === 'market9' && seg[1] === 'remittance' && method === 'POST') {
    const amount = num(body.amount), rate = num(body.rate);
    const feePercent = num(body.fee_percent);
    if (Number.isNaN(amount) || amount === null || amount <= 0)
      return fail(400, 'টাকার পরিমাণ দিন');
    if (Number.isNaN(rate) || rate === null || rate <= 0)
      return fail(400, 'রেট দিন (আপনার জানা রেট — লাইভ রেট নয়)');
    if (Number.isNaN(feePercent) || (feePercent !== null
      && (feePercent < 0 || feePercent > 100)))
      return fail(400, 'ফি শতাংশ ০–১০০-এর মধ্যে দিন');
    const gross = amount * rate;
    const fee = gross * (feePercent || 0) / 100;
    return ok({ amount, rate, fee_percent: feePercent || 0,
      gross: round2(gross), fee: round2(fee), received: round2(gross - fee),
      note: 'আনুমানিক হিসাব — রেট ও ফি আপনার দেওয়া; পাঠানোর আগে ব্যাংক/মোবাইল ব্যাংকিংয়ে যাচাই করুন' });
  }

  // ================= ১৬. ড্রাইভিং (driving quiz + vehicle docs) =================
  const vehicleDocOut = (d) => ({ ...d,
    days_left: /^\d{4}-\d{2}-\d{2}$/.test(d.expiry_date || '')
      ? daysBetween(dhakaToday(), d.expiry_date) : null });
  if (seg[0] === 'driving' && !seg[1] && method === 'GET') {
    const my_vehicle_docs = me
      ? q('SELECT * FROM vehicle_docs WHERE user_id=? ORDER BY expiry_date, id', me.id)
        .map(vehicleDocOut) : [];
    const reminders = my_vehicle_docs.filter(
      (d) => d.days_left !== null && d.days_left <= 30);
    return ok({ questions: DRIVING_QUESTIONS.map((item, idx) => ({
        id: idx, q: item.q, options: item.options })),
      my_vehicle_docs, reminders,
      note: 'অনুশীলনী প্রশ্ন (নিজস্ব লেখা, সাধারণ সড়ক নিরাপত্তা) — অফিসিয়াল পরীক্ষার প্রশ্ন নয়' });
  }
  if (seg[0] === 'driving' && seg[1] === 'quiz' && seg[2] === 'submit' && method === 'POST') {
    const answers = Array.isArray(body.answers) ? body.answers : [];
    let score = 0;
    const results = DRIVING_QUESTIONS.map((item, idx) => {
      const given = Math.trunc(num(answers[idx]) ?? NaN);
      const correct = given === item.answer;
      if (correct) score++;
      return { id: idx, correct, answer_index: item.answer };
    });
    return ok({ score, total: DRIVING_QUESTIONS.length,
      percent: Math.round(score * 1000 / DRIVING_QUESTIONS.length) / 10, results });
  }
  if (seg[0] === 'driving' && seg[1] === 'vehicle-docs' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const vehicle = S(body.vehicle, 300);
    if (!vehicle) return fail(400, 'গাড়ির নাম/নম্বর দিন');
    const r = run('INSERT INTO vehicle_docs(user_id,vehicle,doc_type,expiry_date) VALUES(?,?,?,?)',
      me.id, vehicle, S(body.doc_type, 200), S(body.expiry_date, 20));
    return ok({ doc: vehicleDocOut(one('SELECT * FROM vehicle_docs WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'driving' && seg[1] === 'vehicle-docs' && seg[3] === 'delete' && method === 'POST') {
    if (needAuth()) return true;
    const doc = idAt(2) && one('SELECT * FROM vehicle_docs WHERE id=?', idAt(2));
    if (!doc) return fail(404, 'নথি পাওয়া যায়নি');
    if (doc.user_id !== me.id) return fail(403, 'শুধু নিজের গাড়ির নথি মোছা যাবে');
    run('DELETE FROM vehicle_docs WHERE id=?', doc.id);
    return ok({ ok: true });
  }

  // ================= ১৭. পরিবার (family, private by default) =================
  if (seg[0] === 'family' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const members = q('SELECT * FROM family_members WHERE owner_id=? ORDER BY id', me.id);
    const relations = members.map((m) => ({ member_id: m.id, name: m.name,
      relation: m.relation, parent_id: m.parent_id, spouse_id: m.spouse_id }));
    return ok({ members, relations, note: 'পরিবারের তথ্য শুধু আপনিই দেখতে পারবেন' });
  }
  if (seg[0] === 'family' && seg[1] === 'members' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 200);
    if (!name) return fail(400, 'নাম দিন');
    const birthYear = num(body.birth_year);
    if (Number.isNaN(birthYear)
      || (birthYear !== null && (birthYear < 1850 || birthYear > 2200)))
      return fail(400, 'জন্মসাল ঠিক করে দিন');
    const ownMember = (id) => one(
      'SELECT id FROM family_members WHERE id=? AND owner_id=?', Number(id), me.id);
    let parentId = null, spouseId = null;
    if (body.parent_id) {
      if (!ownMember(body.parent_id)) return fail(400, 'বাবা/মা হিসেবে নিজের তালিকার সদস্য বেছে নিন');
      parentId = Number(body.parent_id);
    }
    if (body.spouse_id) {
      if (!ownMember(body.spouse_id)) return fail(400, 'স্বামী/স্ত্রী হিসেবে নিজের তালিকার সদস্য বেছে নিন');
      spouseId = Number(body.spouse_id);
    }
    const r = run(`INSERT INTO family_members(owner_id,name,relation,birth_year,note,parent_id,spouse_id)
      VALUES(?,?,?,?,?,?,?)`, me.id, name, S(body.relation, 100),
      birthYear === null ? null : Math.trunc(birthYear), S(body.note, 2000),
      parentId, spouseId);
    const member = one('SELECT * FROM family_members WHERE id=?', Number(r.lastInsertRowid));
    if (spouseId) run('UPDATE family_members SET spouse_id=? WHERE id=? AND owner_id=?',
      member.id, spouseId, me.id);
    return ok({ member }, 201);
  }
  if (seg[0] === 'family' && seg[1] === 'members' && seg[3] === 'delete' && method === 'POST') {
    if (needAuth()) return true;
    const member = idAt(2) && one('SELECT * FROM family_members WHERE id=?', idAt(2));
    if (!member) return fail(404, 'সদস্য পাওয়া যায়নি');
    if (member.owner_id !== me.id) return fail(403, 'শুধু নিজের পরিবারের তালিকা বদলানো যাবে');
    run('DELETE FROM family_members WHERE id=?', member.id);
    return ok({ ok: true });
  }

  // ================= ১৮. গ্রাম তালিকা (villages) =================
  if (seg[0] === 'villages' && !seg[1] && method === 'GET') {
    const qq = term('q');
    const villages = q(`SELECT v.*, u.name submitted_by_name FROM villages v
        JOIN users u ON u.id=v.submitted_by
      WHERE (?='' OR v.name LIKE ? OR v.upazila LIKE ? OR v.district LIKE ?
             OR v.details LIKE ? OR v.notable LIKE ?)
      ORDER BY v.id DESC LIMIT 300`,
      qq, like(qq), like(qq), like(qq), like(qq), like(qq));
    return ok({ villages, note: 'গ্রামের তথ্য ব্যবহারকারীদের জমা দেওয়া' });
  }
  if (seg[0] === 'villages' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const name = S(body.name, 200);
    if (!name) return fail(400, 'গ্রামের নাম দিন');
    const r = run(`INSERT INTO villages(submitted_by,name,upazila,district,details,notable,source)
      VALUES(?,?,?,?,?,?,'ব্যবহারকারী জমা')`, me.id, name, S(body.upazila, 200),
      S(body.district, 200), S(body.details, 10000), S(body.notable, 5000));
    return ok({ village: one(`SELECT v.*, u.name submitted_by_name FROM villages v
        JOIN users u ON u.id=v.submitted_by WHERE v.id=?`,
      Number(r.lastInsertRowid)) }, 201);
  }

  return false;
}
