/* Mô phỏng sa hình 3D từng bài – dựng hình phối cảnh bằng Canvas 2D + CSS 3D, không dùng thư viện ngoài */
(function () {
  'use strict';
  const D2R = Math.PI / 180;

  /* ================= ĐƯỜNG ĐI 2D ================= */
  function Turtle(x, y, h) {
    this.x = x;
    this.y = y;
    this.h = h || 0;
    this.pts = [[x, y]];
  }
  Turtle.prototype.fwd = function (d, st) {
    st = st || 0.4;
    const n = Math.max(1, Math.ceil(Math.abs(d) / st)),
      sx = Math.sin(this.h * D2R),
      sy = Math.cos(this.h * D2R),
      x0 = this.x,
      y0 = this.y;
    for (let i = 1; i <= n; i++) this.pts.push([x0 + (sx * d * i) / n, y0 + (sy * d * i) / n]);
    this.x = x0 + sx * d;
    this.y = y0 + sy * d;
    return this;
  };
  /* ang>0: rẽ phải (góc phương vị tăng), ang<0: rẽ trái */
  Turtle.prototype.turn = function (r, ang, st) {
    st = st || 0.35;
    const dir = ang > 0 ? 1 : -1,
      phi = this.h * D2R;
    const cx = this.x + dir * r * Math.cos(phi),
      cy = this.y - dir * r * Math.sin(phi),
      vx = this.x - cx,
      vy = this.y - cy;
    const n = Math.max(2, Math.ceil((Math.abs(ang) * D2R * r) / st));
    for (let i = 1; i <= n; i++) {
      const a = (ang * D2R * i) / n;
      this.pts.push([
        cx + vx * Math.cos(a) + vy * Math.sin(a),
        cy - vx * Math.sin(a) + vy * Math.cos(a),
      ]);
    }
    const a = ang * D2R;
    this.x = cx + vx * Math.cos(a) + vy * Math.sin(a);
    this.y = cy - vx * Math.sin(a) + vy * Math.cos(a);
    this.h += ang;
    return this;
  };
  const rev = (p) => p.slice().reverse();
  function offsetPts(pts, fn) {
    const s = [0];
    for (let i = 1; i < pts.length; i++)
      s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0],
        dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const o = fn(s[i]);
      return [p[0] + dy * o, p[1] - dx * o];
    });
  }
  const bump = (s0, s1, amp) => (s) =>
    s <= s0 || s >= s1 ? 0 : amp * Math.sin((Math.PI * (s - s0)) / (s1 - s0));

  function mkLeg(pts, rv) {
    const s = [0];
    for (let i = 1; i < pts.length; i++)
      s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, s, L: s[s.length - 1], rev: !!rv };
  }
  function legPt(g, d) {
    d = Math.max(0, Math.min(g.L, d));
    let lo = 0,
      hi = g.s.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (g.s[m] <= d) lo = m;
      else hi = m;
    }
    const t = (d - g.s[lo]) / Math.max(1e-9, g.s[hi] - g.s[lo]),
      a = g.pts[lo],
      b = g.pts[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  function legHead(g, d) {
    const p = legPt(g, d - 0.7),
      q = legPt(g, d + 0.7);
    return Math.atan2(q[0] - p[0], q[1] - p[1]);
  }

  /* hồ sơ vận tốc hình thang: tăng tốc – chạy đều – giảm tốc */
  function prof(L, v0, vm, v1, a) {
    a = a || 1;
    if (L < 1e-6) return { T: 0, L: 0, pos: () => 0, vel: () => v1 };
    let d1 = (vm * vm - v0 * v0) / (2 * a),
      d3 = (vm * vm - v1 * v1) / (2 * a);
    if (d1 + d3 > L) {
      vm = Math.sqrt((2 * a * L + v0 * v0 + v1 * v1) / 2);
      d1 = (vm * vm - v0 * v0) / (2 * a);
      d3 = (vm * vm - v1 * v1) / (2 * a);
    }
    if (vm < Math.max(v0, v1) - 1e-6 || d1 < -1e-6 || d3 < -1e-6) {
      const T = (2 * L) / Math.max(0.05, v0 + v1),
        aa = (v1 - v0) / T;
      return {
        T,
        L,
        pos: (t) => (t <= 0 ? 0 : t >= T ? L : v0 * t + 0.5 * aa * t * t),
        vel: (t) => (t >= T ? v1 : v0 + aa * Math.max(0, t)),
      };
    }
    const t1 = (vm - v0) / a,
      t3 = (vm - v1) / a,
      d2 = Math.max(0, L - d1 - d3),
      t2 = vm > 1e-6 ? d2 / vm : 0,
      T = t1 + t2 + t3;
    return {
      T,
      L,
      pos(t) {
        if (t <= 0) return 0;
        if (t < t1) return v0 * t + 0.5 * a * t * t;
        if (t < t1 + t2) return d1 + vm * (t - t1);
        if (t < T) {
          const u = t - t1 - t2;
          return d1 + d2 + vm * u - 0.5 * a * u * u;
        }
        return L;
      },
      vel(t) {
        if (t <= 0) return v0;
        if (t < t1) return v0 + a * t;
        if (t < t1 + t2) return vm;
        if (t < T) return vm - a * (t - t1 - t2);
        return v1;
      },
    };
  }

  /* ================= KỊCH BẢN ================= */
  function Scn() {
    this.legs = [];
    this.ph = [];
    this.ev = [];
    this.t = 0;
    this.cur = { leg: 0, d: 0, v: 0 };
    this.d0 = { leg: 0, d: 0 };
    this.roads = [];
    this.paints = [];
    this.props = [];
    this.dyn = [];
    this.init = { gear: '1', belt: 1, sig: '', light: null, hb: 0 };
    this.cam = 'chase';
    this.extra = null;
    this.stopLine = null;
    this.dur = 0;
  }
  Scn.prototype.leg = function (p, rv) {
    this.legs.push(mkLeg(p, rv));
    return this.legs.length - 1;
  };
  Scn.prototype.start = function (li, d, v) {
    this.cur = { leg: li, d: d || 0, v: v || 0 };
    this.d0 = { leg: li, d: d || 0, v: v || 0 };
    return this;
  };
  Scn.prototype.drive = function (li, dTo, o) {
    o = o || {};
    const same = this.cur.leg === li,
      d0 = same ? this.cur.d : 0,
      v0 = same ? this.cur.v : 0,
      v1 = o.v1 || 0,
      L = Math.abs(dTo - d0);
    const vm = Math.max(o.vm || 2.5, v0, v1),
      pr = prof(L, v0, vm, v1, o.a || 1);
    this.ph.push({ k: 'd', t0: this.t, T: pr.T, leg: li, d0, dir: dTo >= d0 ? 1 : -1, pr });
    this.t += pr.T;
    this.cur = { leg: li, d: dTo, v: v1 };
    return this;
  };
  Scn.prototype.hold = function (T) {
    this.ph.push({ k: 'h', t0: this.t, T, leg: this.cur.leg, d: this.cur.d });
    this.t += T;
    this.cur.v = 0;
    return this;
  };
  Scn.prototype.at = function (dt, e) {
    e.t = this.t + dt;
    this.ev.push(e);
    return this;
  };
  Scn.prototype.when = function (li, d, e) {
    for (let i = this.ph.length - 1; i >= 0; i--) {
      const p = this.ph[i];
      if (p.k !== 'd' || p.leg !== li) continue;
      const e2 = p.d0 + p.dir * p.pr.L,
        lo = Math.min(p.d0, e2) - 1e-6,
        hi = Math.max(p.d0, e2) + 1e-6;
      if (d < lo || d > hi) continue;
      const tg = Math.abs(d - p.d0);
      let a = 0,
        b = p.T;
      for (let k = 0; k < 44; k++) {
        const m = (a + b) / 2;
        if (p.pr.pos(m) < tg) a = m;
        else b = m;
      }
      e.t = p.t0 + b;
      this.ev.push(e);
      return this;
    }
    e.t = this.t;
    this.ev.push(e);
    return this;
  };
  Scn.prototype.road = function (p, w, o) {
    this.roads.push({ p, w, o: o || {} });
    return this;
  };
  Scn.prototype.paint = function (f) {
    this.paints.push(f);
    return this;
  };
  Scn.prototype.prop = function (f) {
    this.props.push(f);
    return this;
  };
  Scn.prototype.end = function (o) {
    this.ev.push({ t: this.t + 0.5, end: o });
    this.dur = this.t + 4.2;
    this.ev.sort((a, b) => a.t - b.t);
    return this;
  };

  function poseAt(S, t) {
    let p = null;
    for (const q of S.ph) {
      if (t >= q.t0) p = q;
      else break;
    }
    let li,
      d,
      v = 0,
      dir = 1;
    if (!p) {
      li = S.d0.leg;
      d = S.d0.d;
      v = S.d0.v || 0;
    } else if (p.k === 'h') {
      li = p.leg;
      d = p.d;
    } else {
      const tt = Math.min(t - p.t0, p.T);
      li = p.leg;
      d = p.d0 + p.dir * p.pr.pos(tt);
      v = p.pr.vel(tt);
      dir = p.dir;
    }
    const g = S.legs[li],
      xy = legPt(g, d),
      h = legHead(g, d);
    const k = (() => {
      const a = legHead(g, d - 1.2),
        b = legHead(g, d + 1.2);
      let x = b - a;
      while (x > Math.PI) x -= 2 * Math.PI;
      while (x < -Math.PI) x += 2 * Math.PI;
      return x / 2.4;
    })();
    return {
      x: xy[0],
      y: xy[1],
      h: g.rev ? h + Math.PI : h,
      v: Math.abs(v),
      back: g.rev || dir < 0,
      li,
      d,
      k: g.rev ? -k : k,
      decel:
        p &&
        p.k === 'd' &&
        p.pr.vel(Math.min(t - p.t0 + 0.15, p.T)) < p.pr.vel(Math.min(t - p.t0, p.T)) - 0.01,
    };
  }
  function stateAt(S, t) {
    const st = {
      cap: null,
      capT: -99,
      sig: S.init.sig,
      belt: S.init.belt,
      gear: S.init.gear,
      light: S.init.light,
      hb: S.init.hb,
      score: 100,
      ded: null,
      dedT: -99,
      lamp: 0,
      bay: 0,
      banner: null,
      bannerT: -99,
      step: -1,
      hud: '',
      end: null,
      dq: 0,
      ext: {},
    };
    for (const e of S.ev) {
      if (e.t > t) break;
      if ('cap' in e) {
        st.cap = e.cap;
        st.capT = e.t;
      }
      if ('sig' in e) st.sig = e.sig;
      if ('belt' in e) st.belt = e.belt;
      if ('gear' in e) st.gear = e.gear;
      if ('light' in e) st.light = e.light;
      if ('hb' in e) st.hb = e.hb;
      if ('lamp' in e) st.lamp = e.lamp;
      if ('bay' in e) st.bay = e.bay;
      if ('hud' in e) st.hud = e.hud;
      if ('step' in e) st.step = e.step;
      if ('ext' in e) Object.assign(st.ext, e.ext);
      if (e.banner) {
        st.banner = e.banner;
        st.bannerT = e.t;
      }
      if (e.ded) {
        st.score -= e.ded[0];
        st.ded = e.ded;
        st.dedT = e.t;
      }
      if (e.stop) {
        st.ded = ['TQ', e.stop];
        st.dedT = e.t;
        st.dq = 1;
      }
      if (e.end) st.end = e.end;
    }
    return st;
  }

  /* ================= DỮ LIỆU 12 BÀI ================= */
  const COMMON = [
    ['Xe chết máy', '−5 mỗi lần'],
    ['Tốc độ động cơ trên 4.000 vòng/phút', '−5 mỗi lần'],
    ['Chạy quá tốc độ quy định (hạng B: 24 km/h)', '−1 mỗi 3 giây'],
    ['Quá thời gian quy định của bài', '−1 mỗi 3 giây'],
    ['Xe leo vỉa hè; xử lý không đúng gây tai nạn', 'Truất quyền'],
  ];
  const W4 = 4.2;
  function baseStraight(S, len, w) {
    S.road(new Turtle(0, -16, 0).fwd(len + 32).pts, w || W4);
    S.prop((K) => {
      K.wall(9.5, -16, 9.5, len + 16, 2.4);
      K.trees(-11, -12, len + 12, 9);
    });
  }

  const CLIPS = [
    {
      n: 1,
      name: 'Xuất phát',
      steps: [
        'Ngồi đúng tư thế, chỉnh ghế và gương, thắt dây an toàn.',
        'Nghe lệnh “Xin mời xuất phát”: bật xi nhan trái.',
        'Đạp côn, vào số 1, nhả phanh tay, nhả côn từ từ cho xe lăn bánh (xe số tự động: đạp phanh, cần số D, nhả phanh).',
        'Qua vạch xuất phát khoảng 5 m thì tắt xi nhan trái.',
        'Xe phải qua vạch xuất phát trong 20 giây kể từ lệnh xuất phát.',
      ],
      errs: [
        ['Không thắt dây an toàn', '−5'],
        ['Không bật xi nhan trái khi xuất phát', '−5'],
        ['Không tắt xi nhan trái khi qua vạch xuất phát khoảng 5 m', '−5'],
        ['Quá 20 giây kể từ lệnh xuất phát chưa qua vạch xuất phát', '−5'],
        ['Quá 30 giây chưa qua vạch xuất phát', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 60);
        S.paint((R) => {
          R.line(-2.1, 4.8, 2.1, 4.8, 0.35);
          R.text('START', 0, 3.1, 1.15);
          R.arrow(0, -5);
        });
        S.prop((K) => {
          K.sign(3.0, 4.6, ['XUẤT PHÁT'], '#1d4f9e');
        });
        const L = S.leg(new Turtle(0, 2, 0).fwd(44).pts);
        S.start(L, 0, 0);
        S.init = { gear: 'N', belt: 0, sig: '', light: null, hb: 1 };
        S.at(0.1, { banner: 'BÀI 1 · XUẤT PHÁT' }).at(0.8, {
          cap: 'Ngồi đúng tư thế, thắt dây an toàn',
          step: 0,
        });
        if (v === 'ok') S.at(1.7, { belt: 1, snd: 'click' });
        S.at(2.8, {
          say: 'Xin mời xuất phát',
          snd: 'start',
          cap: 'Có lệnh “Xin mời xuất phát”: bật xi nhan trái',
          sig: 'L',
          step: 1,
        });
        S.hold(4.8).at(0, {
          cap: 'Đạp côn, vào số 1, nhả phanh tay, nhả côn từ từ',
          gear: '1',
          hb: 0,
          step: 2,
        });
        if (v === 'err') S.at(0.6, { ded: [5, 'Không thắt dây an toàn'] });
        S.hold(0.8).drive(L, 31, { vm: 2.8, v1: 2.8, a: 0.9 });
        if (v === 'ok')
          S.when(L, 7.8, {
            sig: '',
            cap: 'Qua vạch xuất phát khoảng 5 m: tắt xi nhan trái',
            step: 3,
          });
        else
          S.when(L, 12, {
            ded: [5, 'Không tắt xi nhan trái khi qua vạch xuất phát 5 m'],
            cap: 'Lỗi: vẫn để xi nhan trái sau khi qua vạch xuất phát',
          });
        S.drive(L, 40, { vm: 2.8, v1: 0, a: 1.1 });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 1', s: 'Không bị trừ điểm' }
            : {
                ok: 0,
                t: 'Bài 1: bị trừ 10 điểm',
                s: 'Quên thắt dây an toàn và không tắt xi nhan trái',
              },
        );
      },
    },

    {
      n: 2,
      name: 'Dừng xe nhường đường cho người đi bộ',
      steps: [
        'Nghe “Bính boong” là bắt đầu bài: giảm tốc độ, đi số 1.',
        'Quan sát vạch dừng, phanh từ từ cho xe dừng hẳn.',
        'Đầu xe cách vạch dừng không quá 500 mm, không đè lên vạch.',
        'Khởi hành nhẹ nhàng; nghe tiếng “Tu” là hết bài.',
      ],
      errs: [
        ['Không dừng xe ở vạch dừng', '−5'],
        ['Dừng xe chưa đến vạch dừng (cách quá 500 mm)', '−5'],
        ['Dừng xe quá vạch dừng (đè vạch)', '−5'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 55);
        S.paint((R) => {
          R.line(-2.1, 25, 2.1, 25, 0.4);
          R.zebra(-2.1, 2.1, 26.2, 30.2);
          R.text('STOP', 0, 22.9, 1.0);
        });
        S.stopLine = { leg: 0, d: 22.5 };
        const L = S.leg(new Turtle(0, 0, 0).fwd(50).pts);
        S.start(L, 0, 2.6);
        let tw = 0;
        S.drive(L, 9, { vm: 2.6, v1: 2.6 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 2 · DỪNG XE NHƯỜNG ĐƯỜNG CHO NGƯỜI ĐI BỘ',
          cap: '“Bính boong”: bắt đầu bài, giảm tốc độ',
          step: 0,
        });
        const sd = v === 'ok' ? 22.5 : 21.3;
        S.drive(L, sd, { vm: 2.6, v1: 0, a: 0.75 }).at(-2.5, {
          cap: 'Quan sát vạch dừng, phanh từ từ cho xe dừng hẳn',
          step: 1,
        });
        if (v === 'ok') S.at(0.2, { cap: 'Đầu xe cách vạch dừng không quá 500 mm', step: 2 });
        else
          S.at(0.6, {
            ded: [5, 'Dừng xe chưa đến vạch dừng'],
            cap: 'Lỗi: đầu xe cách vạch dừng 1,2 m (quá 500 mm)',
          });
        tw = S.t;
        S.hold(3.2).at(0, { cap: 'Khởi hành nhẹ nhàng qua vạch người đi bộ', step: 3 });
        S.drive(L, 47, { vm: 2.6, v1: 0, a: 1.0 });
        S.when(L, 35, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài' });
        S.prop((K) => {
          const w = K.walker();
          S.dyn.push((t, B) => {
            const u = Math.max(0, Math.min(1, (t - tw + 0.2) / 3.0));
            w(B, -3.6 + 7.2 * u, 28.2, u > 0 && u < 1);
          });
        });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 2', s: 'Dừng đúng vị trí' }
            : { ok: 0, t: 'Bài 2: bị trừ 5 điểm', s: 'Dừng xe chưa đến vạch dừng' },
        );
      },
    },

    {
      n: 3,
      name: 'Dừng và khởi hành xe ngang dốc',
      steps: [
        'Về số 1 từ chân dốc, giữ ga đều cho xe lên dốc.',
        'Dừng xe: đầu xe cách vạch dừng không quá 500 mm; đạp phanh, kéo phanh tay.',
        'Khởi hành: nhả côn từ từ đến khi xe rung nhẹ (nửa côn), giữ chân côn.',
        'Nhả phanh tay, tăng ga nhẹ, nhả côn cho xe lên dốc; không để xe tụt quá 500 mm.',
        'Đi qua vị trí dừng trong 30 giây.',
      ],
      errs: [
        ['Dừng xe chưa đến vạch dừng (cách quá 500 mm)', '−5'],
        ['Không dừng xe ở vạch dừng', 'Truất quyền'],
        ['Dừng xe quá vạch dừng', 'Truất quyền'],
        ['Quá 30 giây không khởi hành qua vị trí dừng', 'Truất quyền'],
        ['Xe tụt dốc quá 500 mm', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 58);
        S.extra = 'hill';
        S.paint((R) => {
          R.slope(-2.1, 2.1, 13, 30, 36, 48);
          R.line(-2.1, 26, 2.1, 26, 0.4);
          R.text('DỐC', 0, 17, 1.1);
        });
        S.prop((K) => {
          K.sign(3.0, 12, ['DỐC', '8%'], '#f2b705', '#111');
        });
        S.stopLine = { leg: 0, d: 23.5 };
        const L = S.leg(new Turtle(0, 0, 0).fwd(56).pts);
        S.start(L, 0, 2.6);
        S.drive(L, 7, { vm: 2.6, v1: 2.6 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 3 · DỪNG VÀ KHỞI HÀNH XE NGANG DỐC',
          cap: 'Về số 1, giữ ga đều cho xe lên dốc',
          step: 0,
        });
        S.drive(L, 23.5, { vm: 2.6, v1: 0, a: 0.8 }).at(-1.8, {
          cap: 'Đến vạch dừng: đạp phanh, dừng xe',
          step: 1,
        });
        S.at(0.4, { hb: 1, cap: 'Kéo phanh tay. Đầu xe cách vạch 0,3 m: đạt' });
        S.hold(2.6);
        if (v === 'ok') {
          S.at(0, { cap: 'Nhả côn từ từ đến khi xe rung nhẹ, giữ chân côn', step: 2 });
          S.hold(1.6).at(0, {
            hb: 0,
            cap: 'Nhả phanh tay, tăng ga nhẹ, nhả côn cho xe lên dốc',
            step: 3,
          });
          S.hold(0.6).drive(L, 52, { vm: 2.6, v1: 0, a: 0.9 });
          S.when(L, 40, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài. Xe không bị tụt dốc', step: 4 });
          return S.end({ ok: 1, t: 'Hoàn thành bài 3', s: 'Khởi hành không tụt dốc' });
        }
        S.at(0, { hb: 0, cap: 'Lỗi: nhả phanh tay khi chưa giữ nửa côn' });
        S.hold(0.5).drive(L, 22.8, { vm: 0.45, v1: 0, a: 0.5 });
        S.at(0, { stop: 'Xe tụt dốc quá 500 mm', cap: 'Xe tụt dốc 0,7 m: truất quyền thi' });
        return S.end({ ok: 0, dq: 1, t: 'Truất quyền thi', s: 'Xe tụt dốc quá 500 mm' });
      },
    },

    {
      n: 4,
      name: 'Qua vệt bánh xe và đường vòng vuông góc',
      steps: [
        'Đi số 1, tốc độ chậm; căn bánh trước bên phải (bên phụ) thẳng với vệt bánh xe.',
        'Giữ thẳng lái để cả bánh trước và bánh sau bên phải đi trên vệt.',
        'Vào đường vuông góc: đánh lái khi đầu xe gần hết đoạn thẳng, trả lái kịp thời.',
        'Không để bánh xe đè vạch; hoàn thành bài trong 2 phút.',
      ],
      errs: [
        ['Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['Bánh xe đè vạch quá 5 giây', '−5 mỗi 5 giây'],
        ['Quá 2 phút không qua bài', '−5'],
        ['Bánh xe trước và sau bên phụ không qua vệt bánh xe', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        S.road(
          [
            [0, -16],
            [0, 36],
            [10, 36],
            [10, 64],
          ],
          4.6,
          { join: 'miter' },
        );
        S.paint((R) => {
          R.rect(0.55, 10, 1.15, 21, '#c9c4b8');
          R.box(0.45, 9.9, 1.25, 21.1, 0.1);
          R.text('VỆT BÁNH XE', -1, 7, 0.6);
        });
        S.prop((K) => {
          K.strip(0.85, 10, 21, 0.3);
          K.sign(3.2, 8, ['VỆT', 'BÁNH XE'], '#1d4f9e');
          K.wall(16, -16, 16, 64, 2.4);
          K.trees(-12, -12, 60, 8);
        });
        S.cam = 'high';
        const base = new Turtle(0, 0, 0)
          .fwd(31.8)
          .turn(4.2, 90)
          .fwd(1.6)
          .turn(4.2, -90)
          .fwd(18).pts;
        const pts = v === 'ok' ? base : offsetPts(base, bump(30, 38.5, 1.15));
        const L = S.leg(pts);
        S.start(L, 0, 2.0);
        S.drive(L, 6, { vm: 2.0, v1: 2.0 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 4 · QUA VỆT BÁNH XE VÀ ĐƯỜNG VÒNG VUÔNG GÓC',
          cap: 'Căn bánh trước bên phải thẳng vệt bánh xe',
          step: 0,
        });
        S.drive(L, 24, { vm: 2.0, v1: 1.6 }).at(-6, {
          cap: 'Giữ thẳng lái: bánh trước và bánh sau bên phải đi trên vệt',
          step: 1,
        });
        S.drive(L, 44, { vm: 1.6, v1: 1.6 }).at(-9, {
          cap: 'Đánh lái khi đầu xe gần hết đoạn thẳng, trả lái kịp thời',
          step: 2,
        });
        if (v === 'err')
          S.when(L, 34.5, {
            ded: [5, 'Bánh xe đè vạch giới hạn'],
            cap: 'Lỗi: ôm cua sớm, bánh sau bên phải đè vạch',
            ext: { line: 1 },
          });
        S.drive(L, 54, { vm: 2, v1: 0, a: 0.9 });
        S.when(L, 50, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài', step: 3 });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 4', s: 'Bánh xe qua vệt, không đè vạch' }
            : { ok: 0, t: 'Bài 4: bị trừ 5 điểm', s: 'Bánh xe đè vạch ở góc cua' },
        );
      },
    },

    {
      n: 5,
      name: 'Qua ngã tư có tín hiệu điều khiển giao thông',
      steps: [
        'Quan sát đèn từ xa, giảm tốc độ khi đến gần ngã tư.',
        'Đèn đỏ: dừng xe trước vạch dừng, đầu xe cách vạch không quá 500 mm.',
        'Đèn xanh: khởi hành, qua ngã tư trong 20 giây; nếu rẽ thì bật xi nhan.',
        'Đèn vàng khi xe đã qua vạch dừng thì đi tiếp; chưa đến vạch thì dừng lại.',
      ],
      errs: [
        ['Vi phạm vượt đèn đỏ', '−10'],
        ['Dừng xe chưa đến vạch hoặc quá vạch dừng', '−5'],
        ['Không bật xi nhan khi rẽ trái, rẽ phải', '−5'],
        ['Quá 20 giây từ khi đèn xanh chưa qua vạch kết thúc ngã tư', '−5'],
        ['Quá 30 giây từ khi đèn xanh chưa qua ngã tư', 'Truất quyền'],
        ['Đi sai vạch khiến thiết bị không ghi nhận đúng trình tự bài', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        S.road(new Turtle(0, -16, 0).fwd(84).pts, 4.4);
        S.road(new Turtle(-24, 30, 90).fwd(48).pts, 4.4);
        S.paint((R) => {
          R.line(-2.2, 26.6, 2.2, 26.6, 0.4);
          R.box(-2.2, 27.8, 2.2, 32.2, 0.12, '#f4f4f0', 1);
          R.arrow(0, 20);
        });
        S.prop((K) => {
          const lt = K.light(3.0, 26.4);
          S.dyn.push((t, B, st) => lt(B, st.light));
          K.light(-3.0, 33.6, 0)(null);
          K.wall(10, -16, 10, 68, 2.4);
          K.trees(-12, -12, 20, 8);
        });
        S.init.light = 'red';
        S.stopLine = { leg: 0, d: 24.1 };
        const L = S.leg(new Turtle(0, 0, 0).fwd(60).pts);
        S.start(L, 0, 2.6);
        S.drive(L, 8, { vm: 2.6, v1: 2.6 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 5 · QUA NGÃ TƯ CÓ ĐÈN TÍN HIỆU',
          cap: 'Quan sát đèn tín hiệu từ xa, giảm tốc độ',
          step: 0,
        });
        if (v === 'ok') {
          S.drive(L, 24.1, { vm: 2.6, v1: 0, a: 0.8 }).at(-1.5, {
            cap: 'Đèn đỏ: dừng xe trước vạch dừng',
            step: 1,
          });
          S.hold(3.2).at(0, {
            light: 'green',
            snd: 'ding',
            cap: 'Đèn xanh: khởi hành, qua ngã tư trong 20 giây',
            step: 2,
          });
          S.hold(0.9).drive(L, 56, { vm: 2.8, v1: 0, a: 1 });
          S.when(L, 42, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài' });
          return S.end({
            ok: 1,
            t: 'Hoàn thành bài 5',
            s: 'Dừng đúng khi đèn đỏ, đi khi đèn xanh',
          });
        }
        S.drive(L, 56, { vm: 2.6, v1: 0, a: 1 });
        S.when(L, 22.0, { cap: 'Lỗi: không dừng khi đèn đỏ' });
        S.when(L, 24.6, { ded: [10, 'Vi phạm vượt đèn đỏ'] });
        S.when(L, 42, { snd: 'tu' });
        return S.end({ ok: 0, t: 'Bài 5: bị trừ 10 điểm', s: 'Vượt đèn đỏ' });
      },
    },

    {
      n: 6,
      name: 'Qua đường vòng quanh co',
      steps: [
        'Đi số 1, tốc độ chậm và đều.',
        'Nhìn xa theo hướng cung đường, đánh lái sớm, giữ xe ở giữa đường.',
        'Chuyển cua: trả lái từ từ rồi đánh lái sang hướng ngược lại.',
        'Không để bánh xe đè vạch; hoàn thành bài trong 2 phút.',
      ],
      errs: [
        ['Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['Bánh xe đè vạch quá 5 giây', '−5 mỗi 5 giây'],
        ['Quá 2 phút không qua bài', '−5'],
      ],
      build(v) {
        const S = new Scn();
        const cl = new Turtle(0, -16, 0).fwd(22).turn(7, 90).turn(7, -180).turn(7, 90).fwd(26).pts;
        S.road(cl, 4.0, { join: 'round' });
        S.prop((K) => {
          K.sign(2.9, 2, ['ĐƯỜNG', 'QUANH CO'], '#f2b705', '#111');
          K.wall(20, -16, 20, 58, 2.4);
          K.trees(-12, -12, 50, 8);
        });
        S.cam = 'high';
        const base = new Turtle(0, -2, 0).fwd(8).turn(7, 90).turn(7, -180).turn(7, 90).fwd(20).pts;
        const pts =
          v === 'ok'
            ? base
            : offsetPts(base, (s) => bump(20, 34, -1.35)(s) + bump(43, 53, 1.35)(s));
        const L = S.leg(pts);
        S.start(L, 0, 2.0);
        S.drive(L, 5, { vm: 2, v1: 2 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 6 · QUA ĐƯỜNG VÒNG QUANH CO',
          cap: 'Đi số 1, tốc độ chậm và đều',
          step: 0,
        });
        S.drive(L, 22, { vm: 2, v1: 2 }).at(-3, {
          cap: 'Nhìn theo cung đường, đánh lái sớm, giữ xe giữa đường',
          step: 1,
        });
        S.drive(L, 48, { vm: 2, v1: 2 }).at(-8, {
          cap: 'Chuyển cua: trả lái từ từ rồi đánh lái ngược lại',
          step: 2,
        });
        if (v === 'err') {
          S.when(L, 27, {
            ded: [5, 'Bánh xe đè vạch giới hạn'],
            cap: 'Lỗi: ôm sát mép trong, bánh xe đè vạch',
            ext: { line: 1 },
          });
          S.when(L, 48, {
            ded: [5, 'Bánh xe đè vạch giới hạn'],
            cap: 'Lỗi lần 2: bánh xe đè vạch, trừ thêm 5 điểm',
            ext: { line: 2 },
          });
        }
        S.drive(L, 62, { vm: 2, v1: 0, a: 0.9 });
        S.when(L, 57, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài', step: 3 });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 6', s: 'Không đè vạch' }
            : { ok: 0, t: 'Bài 6: bị trừ 10 điểm', s: 'Bánh xe đè vạch 2 lần' },
        );
      },
    },

    {
      n: 7,
      name: 'Ghép xe dọc vào nơi đỗ',
      steps: [
        'Đi qua nơi đỗ, giữ xe cách mép đường phía nơi đỗ khoảng 1 m.',
        'Dừng xe khi đuôi xe qua mép nơi đỗ khoảng 1–1,5 m.',
        'Vào số lùi, quan sát gương, đánh hết lái về phía nơi đỗ, lùi chậm.',
        'Xe thẳng nơi đỗ: trả lái thẳng, lùi đến khi có tín hiệu kết thúc (đèn báo).',
        'Tiến xe ra, đánh lái về làn đường; hoàn thành trong 2 phút.',
      ],
      errs: [
        ['Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['Bánh xe đè vạch quá 5 giây', '−5 mỗi 5 giây'],
        ['Xe đã vào nơi đỗ nhưng không có tín hiệu kết thúc', '−5'],
        ['Quá 2 phút không ghép được xe', '−5'],
        ['Kết thúc bài mà còn một phần xe ngoài nơi đỗ', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        S.cam = 'top';
        S.focus = [-5, 22];
        S.road(new Turtle(0, -16, 0).fwd(66).pts, 6.4);
        S.paint((R) => {
          R.rect(-9.4, 19.9, -3.25, 22.7, '#3d4249');
          R.line(-9.4, 19.9, -3.25, 19.9, 0.15);
          R.line(-9.4, 22.7, -3.25, 22.7, 0.15);
          R.line(-9.4, 19.9, -9.4, 22.7, 0.15);
          R.text('P', -6.3, 21.3, 1.4, 0, 'rgba(255,255,255,.35)');
        });
        S.prop((K) => {
          K.posts([
            [-9.4, 19.9],
            [-9.4, 22.7],
            [-3.25, 19.9],
            [-3.25, 22.7],
          ]);
          const lp = K.lamp(-10.2, 23.4);
          S.dyn.push((t, B, st) => lp(B, st.bay));
          K.sign(-4.5, 15.5, ['GHÉP XE', 'DỌC'], '#1d4f9e');
          K.wall(10, -16, 10, 50, 2.4);
          K.trees(-15, -12, 46, 8);
        });
        const r = v === 'ok' ? 4.5 : 3.5,
          px = v === 'ok' ? -6.3 : -5.7;
        const ex = new Turtle(px, 21.3, 90)
          .fwd(-px - 3.8)
          .turn(r, -90)
          .fwd(1.6);
        const Ps = [ex.x, ex.y];
        const A = S.leg(new Turtle(Ps[0], 0, 0).fwd(Ps[1]).pts),
          Bk = S.leg(rev(ex.pts), true),
          O = S.leg(
            new Turtle(px, 21.3, 90)
              .fwd(-px - 3.8)
              .turn(r, -90)
              .fwd(14).pts,
          );
        S.start(A, 0, 2.2);
        S.drive(A, 8, { vm: 2.2, v1: 2.2 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 7 · GHÉP XE DỌC VÀO NƠI ĐỖ',
          cap: 'Đi qua nơi đỗ, cách mép đường khoảng 1 m',
          step: 0,
        });
        S.drive(A, Ps[1], { vm: 2.2, v1: 0, a: 0.8 }).at(-2, {
          cap: 'Dừng xe khi đuôi xe qua mép nơi đỗ khoảng 1–1,5 m',
          step: 1,
        });
        S.hold(1.4).at(0, {
          gear: 'R',
          cap: 'Vào số lùi, đánh hết lái sang trái, lùi chậm',
          step: 2,
        });
        S.drive(Bk, mkLeg(rev(ex.pts)).L, { vm: 1.0, v1: 0, a: 0.6 });
        const bkL = mkLeg(rev(ex.pts)).L;
        S.when(Bk, bkL - 3.0, {
          cap: 'Xe thẳng nơi đỗ: trả lái thẳng, lùi đến khi đèn báo',
          step: 3,
        });
        if (v === 'ok')
          S.at(0.3, { bay: 1, snd: 'ding', cap: 'Đèn báo sáng: xe đã vào đúng nơi đỗ' });
        else {
          S.when(Bk, bkL * 0.42, {
            ded: [5, 'Bánh xe đè vạch giới hạn'],
            cap: 'Lỗi: đánh lái sớm, bánh sau đè vạch',
            ext: { line: 1 },
          });
          S.at(0.8, {
            ded: [5, 'Xe đã vào nơi đỗ nhưng không có tín hiệu kết thúc'],
            cap: 'Lỗi: lùi chưa đủ sâu, đèn báo không sáng',
          });
        }
        S.hold(2.6).at(0, { gear: '1', bay: 0, cap: 'Tiến xe ra, đánh lái về làn đường', step: 4 });
        S.drive(O, mkLeg(O === 2 ? S.legs[2].pts : S.legs[O].pts).L - 1, { vm: 2, v1: 0, a: 0.9 });
        S.when(O, 10, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài' });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 7', s: 'Ghép xe đúng, có tín hiệu kết thúc' }
            : { ok: 0, t: 'Bài 7: bị trừ 10 điểm', s: 'Đè vạch và không có tín hiệu kết thúc' },
        );
      },
    },

    {
      n: 8,
      name: 'Ghép xe ngang vào nơi đỗ',
      steps: [
        'Đi song song nơi đỗ, cách mép khoảng 0,8–1 m.',
        'Dừng xe khi đuôi xe vượt qua đầu nơi đỗ khoảng 1 m.',
        'Lùi chậm, đánh hết lái về phía nơi đỗ đến khi xe chéo khoảng 45°.',
        'Trả lái rồi đánh hết lái ngược lại cho xe vào thẳng nơi đỗ; dừng khi có tín hiệu kết thúc.',
        'Tiến ra: đánh lái ra làn rồi trả lái thẳng.',
      ],
      errs: [
        ['Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['Bánh xe đè vạch quá 5 giây', '−5 mỗi 5 giây'],
        ['Xe đã vào nơi đỗ nhưng không có tín hiệu kết thúc', '−5'],
        ['Quá 2 phút không ghép được xe', '−5'],
        ['Kết thúc bài mà còn một phần xe ngoài nơi đỗ', 'Truất quyền'],
      ],
      build(v) {
        const S = new Scn();
        S.cam = 'top';
        S.focus = [4, 23.5];
        S.road(new Turtle(0, -16, 0).fwd(72).pts, 6.4);
        S.paint((R) => {
          R.rect(3.25, 19.4, 5.95, 27.6, '#3d4249');
          R.line(3.25, 19.4, 5.95, 19.4, 0.15);
          R.line(3.25, 27.6, 5.95, 27.6, 0.15);
          R.line(5.95, 19.4, 5.95, 27.6, 0.15);
          R.text('P', 4.6, 23.5, 1.4, 0, 'rgba(255,255,255,.35)');
        });
        S.prop((K) => {
          K.posts([
            [5.95, 19.4],
            [5.95, 27.6],
            [3.25, 19.4],
            [3.25, 27.6],
          ]);
          const lp = K.lamp(6.8, 28.2);
          S.dyn.push((t, B, st) => lp(B, st.bay));
          K.sign(4.6, 15.8, ['GHÉP XE', 'NGANG'], '#1d4f9e');
          K.wall(11, -16, 11, 56, 2.4);
          K.trees(-12, -12, 52, 8);
        });
        const r = v === 'ok' ? 5.8 : 5.0;
        const ex = new Turtle(4.6, 23.5, 0).turn(r, -45).turn(r, 45).fwd(0.6);
        const Ps = [ex.x, ex.y];
        const A = S.leg(new Turtle(Ps[0], 0, 0).fwd(Ps[1]).pts),
          Bk = S.leg(rev(ex.pts), true),
          O = S.leg(new Turtle(4.6, 23.5, 0).turn(r, -45).turn(r, 45).fwd(16).pts);
        const bkL = S.legs[Bk].L;
        S.start(A, 0, 2.2);
        S.drive(A, 8, { vm: 2.2, v1: 2.2 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 8 · GHÉP XE NGANG VÀO NƠI ĐỖ',
          cap: 'Đi song song nơi đỗ, cách mép khoảng 0,8–1 m',
          step: 0,
        });
        S.drive(A, Ps[1], { vm: 2.2, v1: 0, a: 0.8 }).at(-2, {
          cap: 'Dừng khi đuôi xe vượt đầu nơi đỗ khoảng 1 m',
          step: 1,
        });
        S.hold(1.4).at(0, {
          gear: 'R',
          cap: 'Vào số lùi, đánh hết lái sang phải, lùi chậm',
          step: 2,
        });
        S.drive(Bk, bkL, { vm: 0.95, v1: 0, a: 0.5 });
        S.when(Bk, bkL * 0.5, {
          cap: 'Xe chéo khoảng 45°: trả lái rồi đánh hết lái sang trái',
          step: 3,
        });
        if (v === 'ok')
          S.at(0.3, { bay: 1, snd: 'ding', cap: 'Đèn báo sáng: xe đã vào đúng nơi đỗ' });
        else
          S.when(Bk, bkL * 0.3, {
            ded: [5, 'Bánh xe đè vạch giới hạn'],
            cap: 'Lỗi: đánh lái gấp, bánh sau bên phải đè vạch',
            ext: { line: 1 },
          }).at(0.3, { bay: 1, snd: 'ding' });
        S.hold(2.6).at(0, {
          gear: '1',
          bay: 0,
          cap: 'Tiến ra: đánh lái sang trái ra làn, rồi trả lái thẳng',
          step: 4,
        });
        S.drive(O, S.legs[O].L - 1, { vm: 2, v1: 0, a: 0.9 });
        S.when(O, 12, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài' });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 8', s: 'Ghép xe ngang đúng' }
            : { ok: 0, t: 'Bài 8: bị trừ 5 điểm', s: 'Bánh xe đè vạch khi lùi' },
        );
      },
    },

    {
      n: 9,
      name: 'Tạm dừng ở chỗ có đường sắt chạy qua',
      steps: [
        'Giảm tốc độ, quan sát hai phía đường sắt.',
        'Dừng xe trước vạch dừng, đầu xe cách vạch không quá 500 mm.',
        'Khởi hành, đi qua đường sắt, không dừng trên đường ray.',
      ],
      errs: [
        ['Không dừng xe ở vạch dừng', '−5'],
        ['Dừng xe chưa đến vạch (cách quá 500 mm) hoặc quá vạch dừng', '−5'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 55);
        S.paint((R) => {
          R.line(-2.1, 25, 2.1, 25, 0.4);
          R.rails(28.3, -14, 14);
          R.text('STOP', 0, 22.9, 1.0);
        });
        S.prop((K) => {
          K.railBox(28.3, -14, 14);
          K.barrier(3.3, 26.4);
          K.cross(-3.2, 26.2);
        });
        S.stopLine = { leg: 0, d: 22.5 };
        const L = S.leg(new Turtle(0, 0, 0).fwd(52).pts);
        S.start(L, 0, 2.6);
        S.drive(L, 8, { vm: 2.6, v1: 2.6 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 9 · TẠM DỪNG Ở CHỖ CÓ ĐƯỜNG SẮT CHẠY QUA',
          cap: 'Giảm tốc độ, quan sát hai phía đường sắt',
          step: 0,
        });
        if (v === 'ok') {
          S.drive(L, 22.5, { vm: 2.6, v1: 0, a: 0.8 }).at(0.2, {
            cap: 'Dừng xe trước vạch dừng, đầu xe cách vạch 0,3 m',
            step: 1,
          });
          S.hold(2.6).at(0, { cap: 'Khởi hành, đi qua đường sắt, không dừng trên ray', step: 2 });
          S.drive(L, 48, { vm: 2.6, v1: 0, a: 1 });
          S.when(L, 38, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài' });
          return S.end({ ok: 1, t: 'Hoàn thành bài 9', s: 'Dừng đúng vạch' });
        }
        S.drive(L, 48, { vm: 2.6, v1: 0, a: 1 });
        S.when(L, 20.5, { cap: 'Lỗi: không dừng trước vạch dừng' });
        S.when(L, 23.2, { ded: [5, 'Không dừng xe ở vạch dừng'] });
        S.when(L, 38, { snd: 'tu' });
        return S.end({ ok: 0, t: 'Bài 9: bị trừ 5 điểm', s: 'Không dừng xe ở vạch dừng' });
      },
    },

    {
      n: 10,
      name: 'Thay đổi số trên đường bằng',
      steps: [
        'Nghe “Bính boong”: chuẩn bị tăng số.',
        'Trong 25 m đầu: tăng lên số 2 và tốc độ trên 20 km/h.',
        'Trong 25 m tiếp theo: về số 1, tốc độ dưới 20 km/h.',
        'Xe số tự động: giữ cần số ở D, chỉ thay đổi tốc độ.',
      ],
      errs: [
        ['Không thay đổi số theo quy định', '−5'],
        ['Không thay đổi tốc độ theo quy định', '−5'],
        ['Không thay đổi đúng cả số và tốc độ', '−5'],
        ['Quá 2 phút không qua bài', '−5'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 96);
        S.cam = 'far';
        S.paint((R) => {
          R.line(-2.1, 22, 2.1, 22, 0.2);
          R.line(-2.1, 47, 2.1, 47, 0.2);
          R.line(-2.1, 72, 2.1, 72, 0.2);
          R.text('SỐ 2', 0, 24.5, 0.9);
          R.text('SỐ 1', 0, 49.5, 0.9);
        });
        S.prop((K) => {
          K.sign(3.1, 21, ['SỐ 2', '> 20 km/h'], '#1d4f9e');
          K.sign(3.1, 46, ['SỐ 1', '< 20 km/h'], '#1d4f9e');
        });
        const L = S.leg(new Turtle(0, 0, 0).fwd(92).pts);
        S.start(L, 0, 2.6);
        S.drive(L, 9, { vm: 2.6, v1: 2.6 }).at(0, {
          snd: 'bb',
          banner: 'BÀI 10 · THAY ĐỔI SỐ TRÊN ĐƯỜNG BẰNG',
          cap: '“Bính boong”: chuẩn bị tăng số',
          step: 0,
        });
        S.drive(L, 19.8, { vm: 2.6, v1: 2.6 });
        S.at(0, {
          gear: v === 'ok' ? '2' : '1',
          cap:
            v === 'ok'
              ? 'Tăng lên số 2, tăng tốc trên 20 km/h trong 25 m đầu'
              : 'Lỗi: tăng tốc nhưng vẫn để số 1',
          step: 1,
        });
        S.drive(L, 42, { vm: 6.4, v1: 6.4, a: 1.5 });
        S.drive(L, 44.8, { vm: 6.4, v1: 6.4 });
        if (v === 'ok') {
          S.at(0, { cap: 'Qua 25 m: về số 1, giảm tốc dưới 20 km/h', step: 2 });
          S.drive(L, 56, { vm: 6.4, v1: 3.8, a: 1.4 });
          S.at(0, { gear: '1' });
          S.drive(L, 72, { vm: 3.8, v1: 3.8 });
        } else {
          S.at(0.2, { ded: [5, 'Không thay đổi số theo quy định'] });
          S.drive(L, 72, { vm: 6.2, v1: 6.2 });
          S.at(0, {
            ded: [5, 'Không thay đổi tốc độ theo quy định'],
            cap: 'Lỗi: không giảm tốc dưới 20 km/h',
          });
        }
        S.drive(L, 88, { vm: Math.max(3.8, S.cur.v), v1: 0, a: 1.2 });
        S.when(L, 76, { snd: 'tu', cap: 'Có tiếng “Tu”: hết bài', step: 3 });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Hoàn thành bài 10', s: 'Đổi số và tốc độ đúng quy định' }
            : { ok: 0, t: 'Bài 10: bị trừ 10 điểm', s: 'Không đổi số và không giảm tốc độ' },
        );
      },
    },

    {
      n: 11,
      name: 'Kết thúc',
      steps: [
        'Bật xi nhan phải trước khi qua vạch kết thúc.',
        'Đi qua vạch kết thúc, tắt xi nhan, dừng xe ở nơi quy định.',
        'Tổng điểm từ 80 trở lên là đạt.',
      ],
      errs: [
        ['Không bật xi nhan phải khi qua vạch kết thúc', '−5'],
        ['Không đi qua vạch kết thúc', 'Truất quyền'],
        ['Tổng điểm dưới 80', 'Không đạt'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 55);
        S.paint((R) => {
          R.checker(-2.1, 2.1, 30, 31.2, 0.6);
          R.text('FINISH', 0, 28, 1.1);
        });
        S.prop((K) => {
          K.sign(3.0, 29.5, ['KẾT THÚC'], '#1d7a46');
        });
        const L = S.leg(new Turtle(0, 0, 0).fwd(48).pts);
        S.start(L, 0, 2.6);
        S.drive(L, 8, { vm: 2.6, v1: 2.6 }).at(0, {
          banner: 'BÀI 11 · KẾT THÚC',
          cap: 'Chuẩn bị qua vạch kết thúc',
        });
        if (v === 'ok')
          S.when(L, 10, { sig: 'R', cap: 'Bật xi nhan phải trước khi qua vạch kết thúc', step: 0 });
        S.drive(L, 44, { vm: 2.6, v1: 0, a: 0.9 });
        if (v === 'ok') {
          S.when(L, 29.5, {
            snd: 'pass',
            say: 'Chúc mừng bạn đã hoàn thành bài thi',
            cap: 'Qua vạch kết thúc: tắt xi nhan, dừng xe',
            step: 1,
          });
          S.when(L, 33, { sig: '' });
        } else
          S.when(L, 29.5, {
            ded: [5, 'Không bật xi nhan phải khi qua vạch kết thúc'],
            cap: 'Lỗi: quên bật xi nhan phải',
          });
        return S.end(
          v === 'ok'
            ? { ok: 1, t: 'Chúc mừng bạn đã thi đỗ!', s: 'Tổng điểm từ 80 trở lên' }
            : { ok: 0, t: 'Bài 11: bị trừ 5 điểm', s: 'Không bật xi nhan phải' },
        );
      },
    },

    {
      n: 12,
      name: 'Tình huống nguy hiểm (xuất hiện ngẫu nhiên)',
      steps: [
        'Xe đang chạy, loa trên xe báo và đèn đỏ trên xe sáng.',
        'Phanh dừng xe ngay trong 3 giây.',
        'Bật đèn cảnh báo nguy hiểm trong 5 giây.',
        'Nghe tiếng “Tu” hết tình huống: tắt đèn cảnh báo rồi mới đi tiếp.',
      ],
      errs: [
        ['Không phanh dừng xe trong 3 giây', '−10'],
        ['Không bật đèn cảnh báo nguy hiểm trong 5 giây', '−10'],
        ['Không tắt đèn cảnh báo nguy hiểm trước khi đi tiếp', '−10'],
      ],
      build(v) {
        const S = new Scn();
        baseStraight(S, 70);
        S.cam = 'far';
        const L = S.leg(new Turtle(0, 0, 0).fwd(66).pts);
        S.start(L, 0, 3.0);
        S.drive(L, 8, { vm: 3, v1: 3 }).at(0, {
          banner: 'TÌNH HUỐNG NGUY HIỂM',
          cap: 'Xe đang chạy bình thường trong bài thi',
        });
        S.drive(L, 16, { vm: 3, v1: 3 });
        S.at(0, {
          snd: 'alarm',
          lamp: 1,
          cap: 'Tín hiệu nguy hiểm: phanh dừng xe ngay trong 3 giây',
          step: 0,
        });
        if (v === 'ok') {
          S.drive(L, 16 + 9 / (2 * 3.4), { vm: 3, v1: 0, a: 3.4 });
          S.at(0.2, { step: 1 });
          S.at(0.9, { sig: 'H', cap: 'Bật đèn cảnh báo nguy hiểm (trong 5 giây)', step: 2 });
          S.hold(4.4).at(0, {
            snd: 'tu',
            lamp: 0,
            cap: 'Có tiếng “Tu”: tắt đèn cảnh báo rồi mới đi tiếp',
            step: 3,
          });
          S.at(1.3, { sig: '' });
          S.hold(2.2).drive(L, 50, { vm: 3, v1: 0, a: 1 });
          return S.end({
            ok: 1,
            t: 'Xử lý đúng tình huống',
            s: 'Dừng trong 3 giây, bật đèn trong 5 giây',
          });
        }
        const t0 = S.t;
        S.drive(L, 16 + 9 / (2 * 0.85), { vm: 3, v1: 0, a: 0.85 });
        S.ev.push({
          t: t0 + 3.0,
          ded: [10, 'Không phanh dừng xe trong 3 giây'],
          cap: 'Lỗi: phản ứng chậm, xe chưa dừng sau 3 giây',
        });
        S.ev.push({
          t: t0 + 5.0,
          ded: [10, 'Không bật đèn cảnh báo nguy hiểm trong 5 giây'],
          cap: 'Lỗi: chưa bật đèn cảnh báo sau 5 giây',
        });
        S.ev.push({ t: t0 + 6.2, sig: 'H' });
        S.hold(3.6).at(0, { snd: 'tu', lamp: 0 });
        S.at(1.2, { sig: '' });
        S.hold(2.0).drive(L, 50, { vm: 3, v1: 0, a: 1 });
        return S.end({ ok: 0, t: 'Bị trừ 20 điểm', s: 'Dừng chậm và bật đèn cảnh báo muộn' });
      },
    },
  ];

  /* ================= VIDEO THẬT TỪNG BÀI ================= */
  const VID = {
    1: {
      dur: 19.0,
      ev: [
        ['c', 0.4, 'Thắt dây an toàn, chờ lệnh “Xin mời xuất phát”'],
        ['x', 1.6, 'Không thắt dây an toàn', '−5'],
        ['c', 3.8, 'Bật xi nhan trái, vào số 1, nhả phanh tay, nhả côn từ từ'],
        ['x', 6.0, 'Quá 20 giây chưa qua vạch xuất phát', '−5'],
        ['c', 9.0, 'Qua vạch xuất phát khoảng 5 m thì tắt xi nhan trái'],
        ['x', 11.0, 'Không tắt xi nhan trái sau vạch xuất phát', '−5'],
      ],
    },
    2: {
      dur: 17.0,
      ev: [
        ['c', 0.6, 'Nghe “bính boong”: giảm tốc độ, quan sát vạch dừng'],
        ['c', 4.6, 'Dừng xe, đầu xe cách vạch dừng không quá 500 mm'],
        ['x', 5.6, 'Dừng chưa đến vạch (cách quá 500 mm) hoặc quá vạch', '−5'],
        ['c', 9.6, 'Khởi hành nhẹ nhàng qua vạch người đi bộ'],
        ['x', 10.0, 'Không dừng xe ở vạch dừng', '−5'],
      ],
    },
    3: {
      dur: 18.0,
      ev: [
        ['c', 0.4, 'Về số 1, giữ ga đều cho xe lên dốc'],
        ['c', 6.4, 'Dừng xe trước vạch, kéo phanh tay'],
        ['x', 7.0, 'Không dừng hoặc dừng quá vạch', 'TQ'],
        ['c', 8.6, 'Nhả côn đến khi xe rung nhẹ, nhả phanh tay, tăng ga'],
        ['x', 9.6, 'Xe tụt dốc quá 500 mm', 'TQ'],
        ['x', 11.2, 'Quá 30 giây không khởi hành qua vị trí dừng', 'TQ'],
      ],
    },
    4: {
      dur: 21.0,
      ev: [
        ['c', 0.5, 'Đi số 1, tốc độ chậm, giữ xe giữa làn'],
        ['c', 4.0, 'Đánh lái khi đầu xe gần hết đoạn thẳng'],
        ['x', 6.0, 'Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['c', 9.0, 'Trả lái kịp thời, vào góc cua tiếp theo'],
        ['x', 11.5, 'Bánh xe đè vạch quá 5 giây', '−5 mỗi 5 giây'],
        ['x', 14.0, 'Quá 2 phút không qua bài', '−5'],
      ],
    },
    5: {
      dur: 24.75,
      ev: [
        ['c', 0.4, 'Quan sát đèn tín hiệu từ xa, giảm tốc độ'],
        ['c', 8.4, 'Đèn đỏ: dừng xe trước vạch dừng'],
        ['x', 9.25, 'Vượt đèn đỏ', '−10'],
        ['x', 11.5, 'Dừng xe quá vạch hoặc chưa đến vạch', '−5'],
        ['c', 14.05, 'Đèn xanh: đi qua ngã tư trong 20 giây'],
        ['x', 16.15, 'Quá 20 giây chưa qua ngã tư', '−5'],
        ['x', 17.95, 'Không bật xi nhan khi rẽ', '−5'],
      ],
    },
    6: {
      dur: 26.0,
      ev: [
        ['c', 0.5, 'Đi số 1, tốc độ chậm và đều'],
        ['c', 4.5, 'Nhìn theo cung đường, đánh lái sớm'],
        ['x', 8.0, 'Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['c', 12.5, 'Chuyển cua: trả lái từ từ rồi đánh lái ngược lại'],
        ['x', 16.0, 'Quá 2 phút không qua bài', '−5'],
      ],
    },
    7: {
      dur: 50.0,
      ev: [
        ['c', 0.6, 'Tiến xe qua nơi đỗ, cách mép đường khoảng 1 m'],
        ['c', 9.0, 'Dừng xe, vào số lùi, quan sát gương'],
        ['c', 16.0, 'Đánh lái về phía nơi đỗ, lùi chậm'],
        ['x', 20.0, 'Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['c', 27.4, 'Xe vào hết nơi đỗ, có tín hiệu kết thúc: dừng xe'],
        ['x', 29.0, 'Vào nơi đỗ nhưng không có tín hiệu kết thúc', '−5'],
        ['c', 35.0, 'Tiến xe ra, đánh lái về làn đường'],
        ['x', 38.0, 'Quá 2 phút không ghép được xe', '−5'],
      ],
    },
    8: {
      dur: 61.0,
      ev: [
        ['c', 0.6, 'Dừng khi đuôi xe vượt đầu nơi đỗ khoảng 1 m'],
        ['c', 4.0, 'Vào số lùi, đánh hết lái về phía nơi đỗ'],
        ['c', 12.0, 'Xe chéo khoảng 45°: trả lái'],
        ['x', 15.0, 'Bánh xe đè vạch giới hạn', '−5 mỗi lần'],
        ['c', 18.0, 'Đánh lái ngược lại cho xe vào thẳng nơi đỗ'],
        ['c', 42.6, 'Xe đã vào nơi đỗ: dừng xe'],
        ['x', 44.0, 'Kết thúc mà một phần xe còn ngoài nơi đỗ', 'TQ'],
        ['c', 48.5, 'Tiến ra, đánh lái về làn rồi trả lái thẳng'],
        ['x', 51.0, 'Quá 2 phút không ghép được xe', '−5'],
      ],
    },
    9: {
      dur: 20.0,
      ev: [
        ['c', 0.5, 'Giảm tốc độ, quan sát hai phía đường sắt'],
        ['c', 7.8, 'Dừng xe trước vạch dừng'],
        ['x', 9.0, 'Không dừng xe ở vạch dừng', '−5'],
        ['c', 11.3, 'Khởi hành, đi qua đường sắt, không dừng trên ray'],
        ['x', 13.0, 'Dừng chưa đến vạch hoặc quá vạch', '−5'],
      ],
    },
    10: {
      dur: 20.0,
      ev: [
        ['c', 0.5, 'Chuẩn bị tăng số'],
        ['c', 3.5, 'Lên số 2, tăng tốc trên 20 km/h trong 25 m đầu'],
        ['x', 6.0, 'Không thay đổi số', '−5'],
        ['c', 8.8, 'Về số 1, giảm tốc dưới 20 km/h trong 25 m tiếp theo'],
        ['x', 11.5, 'Không thay đổi tốc độ', '−5'],
      ],
    },
    11: {
      dur: 25.6,
      ev: [
        ['c', 0.5, 'Bật xi nhan phải trước khi qua vạch kết thúc'],
        ['x', 4.0, 'Không bật xi nhan phải khi qua vạch kết thúc', '−5'],
        ['c', 8.5, 'Qua vạch kết thúc, tắt xi nhan, dừng xe'],
        ['x', 11.0, 'Không đi qua vạch kết thúc', 'TQ'],
        ['c', 14.5, 'Tổng điểm từ 80 trở lên là ĐẠT'],
      ],
    },
    12: {
      dur: 26.0,
      ev: [
        ['c', 1.0, 'Xe đang chạy bình thường trong bài thi'],
        ['c', 4.5, 'Có tín hiệu nguy hiểm: phanh dừng xe trong 3 giây'],
        ['x', 7.5, 'Không dừng xe trong 3 giây', '−10'],
        ['c', 9.0, 'Bật đèn cảnh báo nguy hiểm trong 5 giây'],
        ['x', 11.5, 'Không bật đèn cảnh báo trong 5 giây', '−10'],
        ['c', 15.0, 'Hết tình huống: tắt đèn cảnh báo rồi đi tiếp'],
        ['x', 18.0, 'Không tắt đèn cảnh báo trước khi đi tiếp', '−10'],
      ],
    },
  };

  /* ================= ÂM THANH ================= */
  const AU = { ctx: null, on: true };
  function actx() {
    try {
      if (!AU.ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (A) AU.ctx = new A();
      }
      if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
    } catch {
      // Audio is optional when the browser blocks or lacks Web Audio.
    }
    return AU.ctx;
  }
  function tone(f, t0, d, type, g) {
    const c = actx();
    if (!c || !AU.on) return;
    try {
      const o = c.createOscillator(),
        v = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = f;
      const s = c.currentTime + t0;
      v.gain.setValueAtTime(0, s);
      v.gain.linearRampToValueAtTime(g || 0.22, s + 0.015);
      v.gain.exponentialRampToValueAtTime(0.0001, s + d);
      o.connect(v).connect(c.destination);
      o.start(s);
      o.stop(s + d + 0.05);
    } catch {
      // An unavailable audio cue must not interrupt the simulation.
    }
  }
  const SND = {
    bb() {
      tone(988, 0, 0.55, 'triangle', 0.25);
      tone(784, 0.42, 0.9, 'triangle', 0.25);
    },
    tu() {
      tone(523, 0, 0.8, 'square', 0.08);
      tone(523, 0, 0.8, 'sine', 0.18);
    },
    tit() {
      tone(1320, 0, 0.12, 'square', 0.1);
      tone(1320, 0.17, 0.12, 'square', 0.1);
    },
    alarm() {
      for (let i = 0; i < 6; i++) tone(i % 2 ? 620 : 930, i * 0.2, 0.18, 'square', 0.09);
    },
    stop() {
      tone(196, 0, 1, 'sawtooth', 0.14);
      tone(185, 0.05, 1, 'sawtooth', 0.1);
    },
    pass() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.4, 'triangle', 0.22));
    },
    ding() {
      tone(1046, 0, 0.3, 'triangle', 0.2);
    },
    click() {
      tone(1800, 0, 0.05, 'square', 0.08);
    },
    start() {
      tone(784, 0, 0.25, 'triangle', 0.2);
      tone(1046, 0.2, 0.35, 'triangle', 0.2);
    },
  };
  const VIV = (window.SAHINH3D_VI = { v: null, ok: false, checked: false });
  function pickVi() {
    try {
      const vs = speechSynthesis.getVoices();
      if (!vs.length) return;
      VIV.checked = true;
      const vv = vs.filter((x) => /^vi([-_]|$)/i.test(x.lang) || /vietnam|việt/i.test(x.name));
      let sv = '';
      try {
        sv = localStorage.getItem('reader_voice') || '';
      } catch {
        // Keep the default voice when browser storage is unavailable.
      }
      VIV.v =
        vv.find((x) => x.name === sv) ||
        vv.find(
          (x) =>
            /miền nam|southern|sài gòn|saigon|nam bộ/i.test(x.name) &&
            !/nam ?minh|male/i.test(x.name),
        ) ||
        vv.find(
          (x) =>
            /hoai ?my|hoài ?my|linh|mai|nữ|female|google/i.test(x.name) &&
            !/nam ?minh|male/i.test(x.name),
        ) ||
        vv.find((x) => !/nam ?minh|male/i.test(x.name)) ||
        vv[0] ||
        null;
      VIV.ok = !!VIV.v;
      document.querySelectorAll('.vn-voice-note').forEach((e) => (e.hidden = VIV.ok));
    } catch {
      // Voice discovery is optional; retain the current fallback.
    }
  }
  try {
    if ('speechSynthesis' in window) {
      pickVi();
      speechSynthesis.addEventListener('voiceschanged', pickVi);
      setTimeout(() => {
        pickVi();
        VIV.checked = true;
        document.querySelectorAll('.vn-voice-note').forEach((e) => (e.hidden = VIV.ok));
      }, 1500);
    }
  } catch {
    // Continue without voice setup on unsupported browsers.
  }
  /* Đọc trọn câu, không cắt; sau mỗi câu nghỉ 2 giây rồi mới cho chuyển nội dung */
  const SPK = (window.SPK =
    window.SPK ||
    (function () {
      const K = {
        on: false,
        end: 0,
        gap: 2000,
        cur: null,
        busy() {
          if (!window.SAHINH3D_VI || !window.SAHINH3D_VI.ok) return false;
          let sp = false;
          try {
            sp = speechSynthesis.speaking || speechSynthesis.pending;
          } catch {
            // Treat unavailable speech status as idle.
          }
          if (sp || K.on) return true;
          return performance.now() - K.end < K.gap;
        },
        stop() {
          K.on = false;
          K.end = 0;
          try {
            speechSynthesis.cancel();
          } catch {
            // Speech cancellation is best effort.
          }
        },
        say(t, force) {
          const V = window.SAHINH3D_VI;
          if (!V || !V.ok || !t) return;
          try {
            if (force) speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(String(t).replace(/\s+/g, ' ').trim() + ' .');
            u.voice = V.v;
            u.lang = V.v.lang;
            u.rate = 1;
            u.pitch = 1.2;
            K.on = true;
            K.cur = u;
            const done = () => {
              if (K.cur === u) {
                K.on = false;
                K.end = performance.now();
              }
            };
            u.onend = done;
            u.onerror = done;
            const est = 1500 + String(t).length * 110;
            setTimeout(() => {
              if (K.cur === u && K.on) {
                let sp = false;
                try {
                  sp = speechSynthesis.speaking;
                } catch {
                  // Use the existing timeout fallback when speech status is unavailable.
                }
                if (!sp) done();
              }
            }, est);
            speechSynthesis.speak(u);
          } catch {
            K.on = false;
          }
        },
      };
      return K;
    })());
  function say(t) {
    if (!AU.on || !VIV.ok || window.RD_MUTED) return;
    SPK.say(t);
  }

  /* ================= KẾT CẤU MẶT ĐƯỜNG (texture) ================= */
  const COL = { grass: '#6b9a4b', grass2: '#5f8f42', asph: '#45494f', line: '#f1f1ec' };
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  }
  function buildTex(S) {
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = -1e9;
    const ext = (x, y) => {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    };
    S.roads.forEach((r) => r.p.forEach((p) => ext(p[0], p[1])));
    S.legs.forEach((g) => g.pts.forEach((p) => ext(p[0], p[1])));
    x0 -= 22;
    x1 += 22;
    y0 -= 10;
    y1 += 22;
    const sc = Math.min(22, 3400 / Math.max(x1 - x0, y1 - y0));
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((x1 - x0) * sc);
    cv.height = Math.ceil((y1 - y0) * sc);
    const c = cv.getContext('2d');
    const X = (x) => (x - x0) * sc,
      Y = (y) => (y1 - y) * sc;
    c.fillStyle = COL.grass;
    c.fillRect(0, 0, cv.width, cv.height);
    const r = rng(7);
    for (let i = 0; i < (cv.width * cv.height) / 90; i++) {
      c.fillStyle = r() < 0.5 ? COL.grass2 : '#79a856';
      c.fillRect(r() * cv.width, r() * cv.height, 2 + r() * 3, 2 + r() * 3);
    }
    const path = (p) => {
      c.beginPath();
      p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))));
    };
    S.roads.forEach((rd) => {
      c.lineJoin = rd.o.join || 'round';
      c.lineCap = 'butt';
      c.strokeStyle = COL.line;
      c.lineWidth = rd.w * sc;
      path(rd.p);
      c.stroke();
    });
    S.roads.forEach((rd) => {
      c.lineJoin = rd.o.join || 'round';
      c.lineCap = 'butt';
      c.strokeStyle = COL.asph;
      c.lineWidth = (rd.w - 0.32) * sc;
      path(rd.p);
      c.stroke();
    });
    S.roads.forEach((rd) => {
      const a = rd.p[0],
        b = rd.p[1],
        e = rd.p[rd.p.length - 1],
        f = rd.p[rd.p.length - 2];
      [
        [a, b],
        [e, f],
      ].forEach(([p, q]) => {
        const dx = q[0] - p[0],
          dy = q[1] - p[1];
        c.save();
        c.translate(X(p[0]), Y(p[1]));
        c.rotate(Math.atan2(dx, dy));
        const g = c.createLinearGradient(0, 0, 0, -6 * sc);
        g.addColorStop(0, 'rgba(107,154,75,1)');
        g.addColorStop(1, 'rgba(107,154,75,0)');
        c.fillStyle = g;
        c.fillRect(-rd.w * sc, -0.1 * sc, rd.w * 2 * sc, -6 * sc);
        c.restore();
      });
    });
    for (let i = 0; i < (cv.width * cv.height) / 60; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.035)';
      c.fillRect(r() * cv.width, r() * cv.height, 2, 2);
    }
    const R = {
      c,
      sc,
      X,
      Y,
      line(ax, ay, bx, by, w, col) {
        c.strokeStyle = col || COL.line;
        c.lineWidth = (w || 0.15) * sc;
        c.lineCap = 'butt';
        c.beginPath();
        c.moveTo(X(ax), Y(ay));
        c.lineTo(X(bx), Y(by));
        c.stroke();
      },
      rect(ax, ay, bx, by, col) {
        c.fillStyle = col;
        c.fillRect(
          X(Math.min(ax, bx)),
          Y(Math.max(ay, by)),
          Math.abs(bx - ax) * sc,
          Math.abs(by - ay) * sc,
        );
      },
      box(ax, ay, bx, by, w, col, dash) {
        c.strokeStyle = col || COL.line;
        c.lineWidth = (w || 0.15) * sc;
        c.setLineDash(dash ? [0.5 * sc, 0.4 * sc] : []);
        c.strokeRect(
          X(Math.min(ax, bx)),
          Y(Math.max(ay, by)),
          Math.abs(bx - ax) * sc,
          Math.abs(by - ay) * sc,
        );
        c.setLineDash([]);
      },
      text(s, x, y, size, rot, col) {
        c.save();
        c.translate(X(x), Y(y));
        c.rotate(rot || 0);
        c.fillStyle = col || COL.line;
        c.font = `800 ${size * sc}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(s, 0, 0);
        c.restore();
      },
      zebra(ax, bx, ay, by) {
        for (let x = ax + 0.2; x < bx - 0.3; x += 0.85) R.rect(x, ay, x + 0.5, by, COL.line);
      },
      checker(ax, bx, ay, by, cell) {
        let k = 0;
        for (let y = ay; y < by - 1e-6; y += cell, k++)
          for (let x = ax, j = 0; x < bx - 1e-6; x += cell, j++)
            R.rect(
              x,
              y,
              Math.min(bx, x + cell),
              Math.min(by, y + cell),
              (j + k) % 2 ? '#111' : COL.line,
            );
      },
      rails(y, ax, bx) {
        for (let x = ax; x < bx; x += 0.65) R.rect(x, y - 1.25, x + 0.25, y + 1.25, '#6b5844');
        R.line(ax, y - 0.72, bx, y - 0.72, 0.09, '#b9bcc0');
        R.line(ax, y + 0.72, bx, y + 0.72, 0.09, '#b9bcc0');
      },
      arrow(x, y) {
        c.save();
        c.translate(X(x), Y(y));
        c.fillStyle = COL.line;
        c.beginPath();
        const s = sc;
        c.moveTo(0, -2.2 * s);
        c.lineTo(0.7 * s, -1.1 * s);
        c.lineTo(0.25 * s, -1.1 * s);
        c.lineTo(0.25 * s, 1.4 * s);
        c.lineTo(-0.25 * s, 1.4 * s);
        c.lineTo(-0.25 * s, -1.1 * s);
        c.lineTo(-0.7 * s, -1.1 * s);
        c.closePath();
        c.fill();
        c.restore();
      },
      slope(ax, bx, u0, u1, u2, u3) {
        const g = c.createLinearGradient(0, Y(u0), 0, Y(u3));
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop((u1 - u0) / (u3 - u0), 'rgba(255,255,255,.13)');
        g.addColorStop((u2 - u0) / (u3 - u0), 'rgba(0,0,0,.0)');
        g.addColorStop(1, 'rgba(0,0,0,.16)');
        c.fillStyle = g;
        c.fillRect(X(ax), Y(u3), (bx - ax) * sc, (u3 - u0) * sc);
        for (let y = u0; y < u1; y += 1.2) R.line(ax - 0.6, y, ax - 0.25, y + 0.6, 0.08, '#e9e2c0');
        for (let y = u0; y < u1; y += 1.2) R.line(bx + 0.25, y, bx + 0.6, y + 0.6, 0.08, '#e9e2c0');
      },
    };
    S.paints.forEach((f) => f(R));
    return { cv, x0, x1, y0, y1, sc };
  }

  /* ================= HÌNH KHỐI 3D ================= */
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3)
      h = h
        .split('')
        .map((x) => x + x)
        .join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const LGT = (() => {
    const v = [-0.35, -0.45, 0.82],
      l = Math.hypot(...v);
    return v.map((x) => x / l);
  })();
  function shade(col, n, em) {
    if (em) return col;
    const [r, g, b] = hex2rgb(col),
      k = 0.58 + 0.42 * Math.max(0, n[0] * LGT[0] + n[1] * LGT[1] + n[2] * LGT[2]);
    return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
  }
  /* hộp: tâm c, 3 trục nửa cạnh u,v,w (vector thế giới); fc: màu theo mặt {'+x':..,'-y':..} */
  function Box(c, u, v, w, col, o) {
    return { c, u, v, w, col, o: o || {} };
  }
  function boxYaw(x, y, z, hx, hy, hz, yaw, col, o) {
    const cs = Math.cos(yaw),
      sn = Math.sin(yaw);
    return Box([x, y, z], [cs * hx, -sn * hx, 0], [sn * hy, cs * hy, 0], [0, 0, hz], col, o);
  }

  /* ================= TRÌNH PHÁT ================= */
  const CAMS = {
    chase: { B: 8.6, H: 3.7, a: 17, F: 0.92, cy: 0.5 },
    high: { B: 8.8, H: 6.4, a: 31, F: 0.9, cy: 0.46 },
    far: { B: 9.4, H: 3.9, a: 15, F: 0.95, cy: 0.53 },
    top: { B: 0, H: 30, a: 90, F: 1.05, cy: 0.5, fix: 1 },
  };
  const VIEWS = [
    ['auto', 'Tự động'],
    ['chase', 'Sau xe'],
    ['top', 'Trên cao'],
  ];
  function css() {
    if (document.getElementById('v3css')) return;
    const s = document.createElement('style');
    s.id = 'v3css';
    s.textContent = `
.v3{display:grid;gap:14px}
.v3-list{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin}
.v3-li{font:inherit;flex:0 0 auto;display:grid;gap:2px;text-align:left;width:150px;padding:8px 10px;border-radius:10px;border:1px solid var(--line,#dde1e7);background:var(--card,#fff);color:var(--fg,#1b2029);cursor:pointer}
.v3-li b{font-family:var(--display,"Arial Narrow",sans-serif);font-size:1.05rem;color:var(--blue,#1d4f9e)}
.v3-li span{font-size:.8rem;line-height:1.3}
.v3-li[aria-pressed="true"]{border-color:var(--blue,#1d4f9e);background:var(--blue,#1d4f9e);color:#fff}.v3-li[aria-pressed="true"] b{color:#ffd34d}
.v3-stage{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#6b9a4b;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.v3-stage:-webkit-full-screen{border-radius:0;aspect-ratio:auto;width:100vw;height:100vh}
.v3-stage:fullscreen{border-radius:0;aspect-ratio:auto;width:100vw;height:100vh}
.v3-g{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.v3-o{position:absolute;inset:0;width:100%;height:100%}
.v3-vid{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#0d1117}
.v3.vidmode .v3-g,.v3.vidmode .v3-o{visibility:hidden}.v3.vidmode .v3-hud>*:not(.v3-big):not(.v3-end){display:none!important}.v3.vidmode .viewseg{display:none}
.v3-stage{background:#0d1117}
.v3-hud{position:absolute;inset:0;pointer-events:none;font-family:var(--body,system-ui,sans-serif);color:#fff}
.v3-gauge{position:absolute;left:2%;top:3%;display:grid;grid-template-columns:auto auto;gap:0 10px;align-items:end;padding:6px 12px;border-radius:10px;background:rgba(15,20,28,.72)}
.v3-gauge .spd{font-family:var(--display,"Arial Narrow",sans-serif);font-weight:700;font-size:clamp(1.4rem,4.4vw,2.6rem);line-height:1;font-variant-numeric:tabular-nums}
.v3-gauge .u{font-size:.72rem;opacity:.85}
.v3-gauge .gr{grid-column:1/-1;display:flex;gap:10px;font-size:clamp(.66rem,1.6vw,.85rem);font-variant-numeric:tabular-nums;opacity:.95}
.v3-gauge .gr b{color:#ffd34d}
.v3-ind{position:absolute;left:2%;top:calc(3% + clamp(54px,11vw,92px));display:flex;gap:6px}
.v3-ind i{display:grid;place-items:center;width:clamp(22px,4.2vw,32px);height:clamp(22px,4.2vw,32px);border-radius:7px;background:rgba(15,20,28,.6);font-style:normal;font-size:clamp(.6rem,1.4vw,.8rem);font-weight:700;color:rgba(255,255,255,.35)}
.v3-ind i svg{width:70%;height:70%;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.v3-ind i.on{color:#3ddc84}.v3-ind i.warn{color:#ff5a5a}.v3-ind i.blink{color:#ffb020}.v3-ind i.red{background:#d21f2c;color:#fff}
.v3-score{position:absolute;right:2%;top:3%;text-align:right;padding:6px 12px;border-radius:10px;background:rgba(15,20,28,.72)}
.v3-score span{display:block;font-size:.7rem;opacity:.85;letter-spacing:.06em;text-transform:uppercase}
.v3-score b{font-family:var(--display,"Arial Narrow",sans-serif);font-size:clamp(1.4rem,4.4vw,2.6rem);line-height:1;font-variant-numeric:tabular-nums}
.v3-score b.low{color:#ff8080}
.v3-banner{position:absolute;left:50%;top:4%;transform:translateX(-50%);max-width:58%;padding:6px 14px;border-radius:8px;background:rgba(29,79,158,.92);font-family:var(--display,"Arial Narrow",sans-serif);font-weight:700;font-size:clamp(.8rem,2.2vw,1.35rem);letter-spacing:.03em;text-align:center;opacity:0;transition:opacity .35s}
.v3-banner.show{opacity:1}
.v3-dist{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:4px 12px;border-radius:99px;background:rgba(15,20,28,.75);font-weight:700;font-size:clamp(.7rem,1.8vw,.95rem);font-variant-numeric:tabular-nums;white-space:nowrap}
.v3-dist.ok{background:rgba(29,122,70,.92)}.v3-dist.bad{background:rgba(200,32,47,.92)}
.v3-pop{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%) scale(.9);padding:10px 18px;border-radius:12px;background:rgba(200,32,47,.95);text-align:center;opacity:0;transition:opacity .25s,transform .25s;max-width:80%}
.v3-pop.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
.v3-pop b{display:block;font-family:var(--display,"Arial Narrow",sans-serif);font-size:clamp(1.6rem,5vw,3rem);line-height:1}
.v3-pop span{font-size:clamp(.72rem,1.9vw,1rem);font-weight:600}
.v3-cap{position:absolute;left:3%;right:3%;bottom:4%;text-align:center;font-weight:800;font-size:clamp(.82rem,2.4vw,1.5rem);line-height:1.25;color:#ff2b2b;text-shadow:0 0 3px #000,0 0 3px #000,0 2px 6px rgba(0,0,0,.9);opacity:0;transition:opacity .3s;text-transform:uppercase;letter-spacing:.01em}
.v3-cap.show{opacity:1}
.v3-hill{position:absolute;right:2%;bottom:16%;width:30%;max-width:260px;aspect-ratio:2.4/1;border-radius:8px;background:rgba(15,20,28,.72)}
.v3-end{position:absolute;inset:0;display:grid;place-items:center;background:rgba(10,14,20,.6);opacity:0;transition:opacity .35s;pointer-events:none}
.v3-end.show{opacity:1;pointer-events:auto}
.v3-endc{display:grid;gap:8px;justify-items:center;text-align:center;padding:18px 22px;border-radius:14px;background:rgba(15,20,28,.9);max-width:86%}
.v3-endc b{font-family:var(--display,"Arial Narrow",sans-serif);font-size:clamp(1.4rem,4.6vw,2.6rem);line-height:1.05}
.v3-endc .ok{color:#3ddc84}.v3-endc .bad{color:#ff8a3d}.v3-endc .dq{color:#ff5a5a}
.v3-endc span{font-size:clamp(.78rem,2vw,1rem);color:#d6dbe4}
.v3-endc .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px}
.v3-endc button{font:inherit;font-weight:700;padding:8px 14px;border-radius:8px;border:0;background:#fff;color:#1b2029;cursor:pointer}
.v3-endc button.alt{background:#f2b705}
.v3-big{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:clamp(56px,12vw,88px);height:clamp(56px,12vw,88px);border-radius:50%;border:0;background:rgba(15,20,28,.72);color:#fff;cursor:pointer;display:grid;place-items:center;pointer-events:auto}
.v3-big svg{width:42%;height:42%;fill:currentColor;margin-left:6%}
.v3-big[hidden]{display:none}
.v3-ctrl{display:grid;grid-template-columns:auto auto minmax(80px,1fr) auto;gap:8px 10px;align-items:center}
.v3-ctrl .pb{font:inherit;width:44px;height:44px;border-radius:50%;border:0;background:var(--blue,#1d4f9e);color:#fff;cursor:pointer;display:grid;place-items:center}
.v3-ctrl .pb svg{width:18px;height:18px;fill:currentColor}
.v3-ctrl .tm{font-variant-numeric:tabular-nums;font-size:.86rem;color:var(--muted,#5d6675);white-space:nowrap}
.v3-ctrl input[type=range]{width:100%;accent-color:var(--blue,#1d4f9e)}
.v3-ctrl .fs{font:inherit;font-size:.86rem;padding:8px 10px;border-radius:8px;border:1px solid var(--line,#dde1e7);background:var(--card,#fff);color:var(--fg,#1b2029);cursor:pointer}
.v3-opts{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}
.v3-seg{display:inline-flex;border:1px solid var(--line,#dde1e7);border-radius:9px;overflow:hidden}
.v3-seg button{font:inherit;font-size:.88rem;font-weight:600;padding:8px 12px;border:0;background:var(--card,#fff);color:var(--muted,#5d6675);cursor:pointer}
.v3-seg button[aria-pressed="true"]{background:var(--asphalt,#1d2430);color:#fff}
.v3-seg button.err[aria-pressed="true"]{background:var(--red,#c8202f)}
.v3-seg button.okv[aria-pressed="true"]{background:var(--green,#1d7a46)}
.v3-opts label{display:flex;gap:6px;align-items:center;font-size:.88rem;color:var(--muted,#5d6675)}
.v3-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}
.v3-box{display:grid;gap:10px;padding:16px;border-radius:12px;border:1px solid var(--line,#dde1e7);background:var(--card,#fff)}
.v3-box h4{margin:0;font-family:var(--display,"Arial Narrow",sans-serif);font-size:1.25rem}
.v3-steps{list-style:none;margin:0;padding:0;display:grid;gap:6px;counter-reset:s}
.v3-steps li{counter-increment:s;display:grid;grid-template-columns:28px 1fr;gap:10px;align-items:start;padding:8px;border-radius:9px;line-height:1.45}
.v3-steps li::before{content:counter(s);display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--bg,#f3f4f6);font-weight:700;font-size:.85rem}
.v3-steps li.cur{background:var(--blue-soft,#e6eef9)}.v3-steps li.cur::before{background:var(--blue,#1d4f9e);color:#fff}
.v3-steps li.done::before{background:var(--green,#1d7a46);color:#fff}
.v3-errs{width:100%;border-collapse:collapse;font-size:.92rem}
.v3-errs td{padding:7px 6px;border-bottom:1px solid var(--line,#dde1e7);vertical-align:top}
.v3-errs td:last-child{text-align:right;white-space:nowrap;font-weight:700}
.v3-errs tr.hit td{background:var(--red-soft,#fbe9ea)}
.v3-errs .tq{color:var(--red,#c8202f)}.v3-errs .pt{color:var(--amber,#b7860b)}
.v3-errs .cm td{color:var(--muted,#5d6675);font-size:.86rem}
.v3-note{font-size:.84rem;color:var(--muted,#5d6675)}
@media (max-width:560px){.v3-banner{top:30%;max-width:88%;font-size:.78rem;padding:4px 10px}.v3-hill{width:36%;bottom:20%}.v3-endc{padding:10px 12px;gap:4px}.v3-endc button{padding:6px 9px;font-size:.78rem}.v3-endc span{display:none}.v3-ctrl{grid-template-columns:auto minmax(60px,1fr) auto}.v3-ctrl .tm{grid-column:1/-1;order:5}.v3-li{width:128px}}
@media (prefers-reduced-motion:reduce){.v3-banner,.v3-pop,.v3-cap,.v3-end{transition:none}}
`;
    document.head.appendChild(s);
  }
  const ICO = {
    belt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.2"/><path d="M8 21v-7l-2-5h12l-2 5v7M7 9l10 8"/></svg>',
    L: '<svg viewBox="0 0 24 24"><path d="M10 6l-6 6 6 6M4 12h16"/></svg>',
    R: '<svg viewBox="0 0 24 24"><path d="M14 6l6 6-6 6M20 12H4"/></svg>',
    H: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4"/></svg>',
    P: '<b style="font-size:1.05em">P</b>',
    lamp: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  };
  const fmt = (s) => {
    s = Math.max(0, s);
    const m = Math.floor(s / 60),
      x = Math.floor(s % 60);
    return String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0');
  };
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );

  function Player(root) {
    css();
    this.root = root;
    this.i = 0;
    this.v = 'ok';
    this.t = 0;
    this.play = false;
    this.rate = 1;
    this.view = 'auto';
    this.cache = {};
    this.lastT = 0;
    this.camH = null;
    root.classList.add('v3');
    root.innerHTML = `
 <div class="v3-list" role="group" aria-label="Chọn bài">${CLIPS.map((c, i) => `<button class="v3-li" data-i="${i}" aria-pressed="${i === 0}"><b>${c.n < 12 ? 'Bài ' + c.n : 'Tình huống'}</b><span>${esc(c.name)}</span></button>`).join('')}</div>
 <div class="v3-stage" tabindex="0" aria-label="Video mô phỏng bài thi sa hình">
  <canvas class="v3-g"></canvas><canvas class="v3-o"></canvas><video class="v3-vid" playsinline muted preload="metadata" hidden></video>
  <div class="v3-hud">
   <div class="v3-gauge"><b class="spd">0</b><span class="u">km/h</span><div class="gr"><span>Số <b class="gear">1</b></span><span class="clk">00:00</span></div></div>
   <div class="v3-ind"><i class="belt" title="Dây an toàn">${ICO.belt}</i><i class="sL" title="Xi nhan trái">${ICO.L}</i><i class="sR" title="Xi nhan phải">${ICO.R}</i><i class="sH" title="Đèn cảnh báo nguy hiểm">${ICO.H}</i><i class="hb" title="Phanh tay">${ICO.P}</i><i class="lmp" title="Đèn báo tình huống nguy hiểm">${ICO.lamp}</i></div>
   <div class="v3-score"><span>Điểm</span><b>100</b></div>
   <div class="v3-banner"></div><div class="v3-dist" hidden></div>
   <div class="v3-pop"><b></b><span></span></div>
   <div class="v3-cap"></div>
   <canvas class="v3-hill" hidden></canvas>
   <div class="v3-end"><div class="v3-endc"><b></b><span></span><div class="row"><button class="again">Xem lại</button><button class="alt other"></button><button class="next">Bài tiếp theo</button></div></div></div>
   <button class="v3-big" aria-label="Phát"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></button>
  </div>
 </div>
 <div class="v3-ctrl"><button class="pb" aria-label="Phát"></button><span class="tm">00:00 / 00:00</span><input type="range" min="0" max="1000" value="0" aria-label="Tua"><button class="fs" aria-label="Toàn màn hình">⤢ Toàn màn hình</button></div>
 <div class="v3-opts">
  <div class="v3-seg" role="group" aria-label="Phiên bản"><button class="okv" data-v="ok" aria-pressed="true">Làm đúng (video thật)</button><button class="err" data-v="err" aria-pressed="false">Lỗi thường gặp (mô phỏng)</button></div>
  <div class="v3-seg viewseg" role="group" aria-label="Góc nhìn">${VIEWS.map(([k, l]) => `<button data-view="${k}" aria-pressed="${k === 'auto'}">${l}</button>`).join('')}</div>
  <div class="v3-seg" role="group" aria-label="Tốc độ phát"><button data-r="0.5" aria-pressed="false">0,5×</button><button data-r="1" aria-pressed="true">1×</button><button data-r="2" aria-pressed="false">2×</button></div>
  <label><input type="checkbox" class="snd" checked> Âm thanh và giọng đọc tiếng Việt</label><span class="v3-note vn-voice-note" hidden>Máy này chưa có giọng đọc tiếng Việt nên chỉ phát âm báo (bính boong, tu, tít). Phụ đề vẫn hiện đầy đủ.</span>
 </div>
 <div class="v3-info"><div class="v3-box"><h4>Cách làm</h4><ol class="v3-steps"></ol></div><div class="v3-box"><h4>Lỗi trừ điểm</h4><table class="v3-errs"><tbody></tbody></table><p class="v3-note">Mức trừ điểm tham khảo cho hạng B; đối chiếu biểu chấm điểm trong Phụ lục Thông tư 108/2026/TT-BCA. Quy định đổi số ở bài 10 là cách làm phổ biến tại các sân sát hạch.</p></div></div>`;
    const q = (s) => root.querySelector(s);
    this.q = q;
    this.stage = q('.v3-stage');
    this.g = q('.v3-g');
    this.o = q('.v3-o');
    this.gc = this.g.getContext('2d');
    this.oc = this.o.getContext('2d');
    this.hill = q('.v3-hill');
    root
      .querySelectorAll('.v3-li')
      .forEach((b) => (b.onclick = () => this.load(+b.dataset.i, this.v, true)));
    root
      .querySelectorAll('[data-v]')
      .forEach((b) => (b.onclick = () => this.load(this.i, b.dataset.v, true)));
    root.querySelectorAll('[data-view]').forEach(
      (b) =>
        (b.onclick = () => {
          this.view = b.dataset.view;
          root
            .querySelectorAll('[data-view]')
            .forEach((x) => x.setAttribute('aria-pressed', x === b));
          this.camH = null;
          this.draw();
        }),
    );
    root.querySelectorAll('[data-r]').forEach(
      (b) =>
        (b.onclick = () => {
          this.rate = +b.dataset.r;
          try {
            this.vid.playbackRate = this.rate;
          } catch {
            // Retain the selected UI speed if media playback rate is unavailable.
          }
          root.querySelectorAll('[data-r]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        }),
    );
    q('.snd').onchange = (e) => {
      AU.on = e.target.checked;
      if (!AU.on)
        try {
          speechSynthesis.cancel();
        } catch {
          // Continue with audio disabled if speech cancellation fails.
        }
    };
    this.vid = q('.v3-vid');
    const vd = this.vid;
    vd.onended = () => {
      this.setPlay(false);
      this.vend(true);
    };
    vd.onplay = () => {
      this.play = true;
      this.setPlay(true, 1);
    };
    vd.onpause = () => {
      if (!vd.ended && !this.spkHold) this.setPlay(false, 1);
    };
    vd.onclick = () => tog();
    const tog = () => {
      actx();
      if (this.t >= this.dur() - 0.05) {
        this.seek(0);
      }
      this.setPlay(!this.play);
    };
    q('.pb').onclick = tog;
    q('.v3-big').onclick = tog;
    this.o.onclick = tog;
    this.stage.onkeydown = (e) => {
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        tog();
      } else if (e.key === 'ArrowRight') {
        this.seek(this.t + 5);
      } else if (e.key === 'ArrowLeft') {
        this.seek(this.t - 5);
      }
    };
    const rg = q('input[type=range]');
    rg.oninput = () => {
      this.seek((rg.value / 1000) * this.dur());
    };
    q('.fs').onclick = () => {
      try {
        const d = document,
          st = this.stage,
          fe = d.fullscreenElement || d.webkitFullscreenElement;
        if (fe) {
          (d.exitFullscreen || d.webkitExitFullscreen).call(d);
          return;
        }
        if (st.requestFullscreen) st.requestFullscreen();
        else if (st.webkitRequestFullscreen) st.webkitRequestFullscreen();
        else if (this.vm && this.vid.webkitEnterFullscreen) this.vid.webkitEnterFullscreen();
        else if (this.o.webkitEnterFullscreen) this.o.webkitEnterFullscreen();
      } catch {
        // Remain in the current view when fullscreen is unavailable.
      }
    };
    q('.again').onclick = () => {
      this.seek(0);
      this.setPlay(true);
    };
    this.q('.v3-end').addEventListener('click', (e) => {
      if (e.target === this.q('.v3-end')) this.vend(false);
    });
    q('.other').onclick = () => this.load(this.i, this.v === 'ok' ? 'err' : 'ok', true);
    q('.next').onclick = () => this.load((this.i + 1) % CLIPS.length, 'ok', true);
    window.addEventListener('gplx-play', (ev) => {
      if (ev.detail !== 'v3' && this.play) this.setPlay(false);
    });
    this.ro = new ResizeObserver(() => {
      this.layout();
      this.draw();
    });
    this.ro.observe(this.stage);
    this.load(0, 'ok', false);
    const loop = (ts) => {
      if (!this.root.isConnected) {
        this.dead = true;
        return;
      }
      const dt = this.lastTs ? Math.min(0.1, (ts - this.lastTs) / 1000) : 0;
      this.lastTs = ts;
      if (this.vm) {
        const vd = this.vid;
        let nt = vd.currentTime || 0;
        if (this.play && AU.on) {
          const nx = this.VD.ev.find((e) => e[0] === 'c' && e[1] > this.t && e[1] <= nt + 0.12);
          if (nx && SPK.busy()) {
            if (!vd.paused) {
              this.spkHold = true;
              try {
                vd.pause();
              } catch {
                // Continue using the existing speech hold logic if pause fails.
              }
            }
            nt = this.t;
          } else if (this.spkHold && !SPK.busy()) {
            this.spkHold = false;
            const pr = vd.play();
            if (pr && pr.catch) pr.catch(() => {});
          }
        }
        if (this.play && nt > this.t && nt - this.t < 1) this.fireV(this.t, nt);
        this.t = Math.max(this.t, nt);
        this.hudV();
      } else {
        if (this.play) {
          let nt = Math.min(this.S.dur, this.t + dt * this.rate);
          if (AU.on && SPK.busy()) {
            const nx = this.S.ev.find(
              (e) => e.t > this.t && e.t <= nt && (e.say || e.ded || e.stop),
            );
            if (nx) nt = Math.max(this.t, nx.t - 0.001);
          }
          this.fire(this.t, nt);
          this.t = nt;
          if (this.t >= this.S.dur && !(AU.on && SPK.busy())) {
            this.setPlay(false);
          }
        }
        this.draw(dt);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  Player.prototype.setPlay = function (p, fromVid) {
    if (p && !this.play) {
      SPK.stop();
      window.dispatchEvent(new CustomEvent('gplx-play', { detail: 'v3' }));
    }
    this.play = p;
    if (this.vm && !fromVid) {
      try {
        if (p) {
          this.vend(false);
          const pr = this.vid.play();
          if (pr && pr.catch) pr.catch(() => {});
        } else this.vid.pause();
      } catch {
        // Keep the playback controls usable if the media operation fails.
      }
    }
    const pb = this.q('.pb');
    pb.innerHTML = p
      ? '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
    pb.setAttribute('aria-label', p ? 'Tạm dừng' : 'Phát');
    this.q('.v3-big').hidden = p || (!this.vm && this.t >= this.S.dur - 3.6);
    if (!p) {
      this.spkHold = false;
      SPK.stop();
    }
  };
  Player.prototype.dur = function () {
    return this.vm ? this.vid.duration || this.VD.dur : this.S.dur;
  };
  Player.prototype.vbase = function () {
    return window.SAHINH3D_VIDEO_BASE || 'video/';
  };
  Player.prototype.vend = function (show) {
    const en = this.q('.v3-end');
    en.classList.toggle('show', !!show);
    if (show) {
      const b = en.querySelector('b');
      b.textContent = 'Đạt · 100/100';
      b.className = 'ok';
      en.querySelector('span').textContent =
        'Bài làm mẫu không bị trừ điểm. Xem thêm các lỗi thường gặp ở bản mô phỏng.';
      this.q('.v3-big').hidden = true;
    }
  };
  Player.prototype.fireV = function (a, b) {
    for (const e of this.VD.ev) {
      if (e[1] <= a || e[1] > b) continue;
      if (e[0] === 'c') say(e[2]);
      else SND.tit();
    }
    if (a < 0.25 && b >= 0.25 && CLIPS[this.i].n > 1 && CLIPS[this.i].n !== 11) SND.bb();
  };
  Player.prototype.hudV = function () {
    const t = this.t,
      D = this.dur();
    const rg = this.q('input[type=range]');
    if (document.activeElement !== rg) rg.value = Math.round((t / D) * 1000) || 0;
    this.q('.tm').textContent = fmt(t) + ' / ' + fmt(D);
    const caps = this.VD.ev.filter((e) => e[0] === 'c');
    let st = -1;
    caps.forEach((e, i) => {
      if (e[1] <= t + 0.05) st = i;
    });
    if (st !== this.lastStep) {
      this.lastStep = st;
      this.root.querySelectorAll('.v3-steps li').forEach((li, i) => {
        li.className = i === st ? 'cur' : i < st ? 'done' : '';
      });
    }
  };
  Player.prototype.load = function (i, v, auto) {
    try {
      this.root
        .querySelectorAll('.vn-voice-note')
        .forEach((e) => (e.hidden = VIV.ok || !VIV.checked));
    } catch {
      // Voice notices are optional UI.
    }
    this.i = i;
    this.v = v;
    const C = CLIPS[i];
    this.S = C.build(v);
    this.S.ev.sort((a, b) => a.t - b.t);
    this.VD = VID[C.n];
    this.vm = v === 'ok' && !!this.VD;
    this.root.classList.toggle('vidmode', this.vm);
    const vd = this.vid;
    vd.hidden = !this.vm;
    try {
      vd.pause();
    } catch {
      // Continue loading the next clip even if pause fails.
    }
    if (this.vm) {
      vd.src = this.vbase() + 'bai' + C.n + '.mp4';
      vd.playbackRate = this.rate;
      try {
        vd.load();
      } catch {
        // The media element may reject loading; keep the existing fallback.
      }
    } else {
      vd.removeAttribute('src');
      try {
        vd.load();
      } catch {
        // Continue canvas playback if the media element cannot reload.
      }
    }
    this.vend(false);
    if (!this.cache[i]) this.cache[i] = buildTex(this.S);
    this.tex = this.cache[i];
    const pS = this.S;
    this.boxes = [];
    const K = mkKit(this.boxes);
    pS.props.forEach((f) => f(K));
    this.root
      .querySelectorAll('.v3-li')
      .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.i === i));
    const li = this.root.querySelector(`.v3-li[data-i="${i}"]`);
    if (li && auto) li.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.root
      .querySelectorAll('[data-v]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
    this.q('.v3-steps').innerHTML = (
      this.vm ? this.VD.ev.filter((e) => e[0] === 'c').map((e) => e[2]) : C.steps
    )
      .map((s) => `<li>${esc(s)}</li>`)
      .join('');
    this.q('.v3-errs tbody').innerHTML =
      C.errs
        .map(
          (e) =>
            `<tr data-e="${esc(e[0])}"><td>${esc(e[0])}</td><td class="${/Truất|Không đạt/.test(e[1]) ? 'tq' : 'pt'}">${esc(e[1])}</td></tr>`,
        )
        .join('') +
      COMMON.map(
        (e) =>
          `<tr class="cm"><td>${esc(e[0])}</td><td class="${/Truất/.test(e[1]) ? 'tq' : ''}">${esc(e[1])}</td></tr>`,
      ).join('');
    this.q('.other').textContent = v === 'ok' ? 'Xem lỗi thường gặp' : 'Xem cách làm đúng';
    this.q('.next').hidden = i === CLIPS.length - 1;
    this.hill.hidden = this.S.extra !== 'hill';
    this.camH = null;
    this.t = 0;
    this.lastStep = -2;
    this.layout();
    this.setPlay(!!auto);
    if (auto) actx();
  };
  Player.prototype.seek = function (t) {
    if (this.vm) {
      t = Math.max(0, Math.min(this.dur(), t));
      try {
        this.vid.currentTime = t;
      } catch {
        // Keep the requested simulation position if media seeking fails.
      }
      this.t = t;
      this.vend(false);
      try {
        speechSynthesis.cancel();
      } catch {
        // Speech cancellation is best effort during seeking.
      }
      this.hudV();
      return;
    }
    this.t = Math.max(0, Math.min(this.S.dur, t));
    this.camH = null;
    try {
      speechSynthesis.cancel();
    } catch {
      // Speech cancellation is best effort during seeking.
    }
    this.q('.v3-big').hidden = this.play || this.t >= this.S.dur - 3.6;
    this.draw();
  };
  Player.prototype.fire = function (a, b) {
    for (const e of this.S.ev) {
      if (e.t <= a) continue;
      if (e.t > b) break;
      if (e.snd && SND[e.snd]) SND[e.snd]();
      if (e.ded) {
        SND.tit();
        say('Trừ ' + e.ded[0] + ' điểm. ' + e.ded[1]);
      }
      if (e.stop) {
        SND.stop();
        say(e.stop + '. Truất quyền thi');
      }
      if (e.say && !e.ded && !e.stop) setTimeout(() => say(e.say), e.snd ? 450 : 0);
    }
  };
  Player.prototype.cam = function () {
    const v = this.view === 'auto' ? this.S.cam : this.view;
    return CAMS[v === 'chase' ? 'chase' : v] || CAMS.chase;
  };
  Player.prototype.layout = function () {
    const r = this.stage.getBoundingClientRect();
    const W = Math.max(200, r.width),
      H = Math.max(112, r.height);
    this.W = W;
    this.H = H;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.o.width = Math.round(W * dpr);
    this.o.height = Math.round(H * dpr);
    this.dpr = dpr;
    const C = this.cam();
    const F = C.F * W;
    const s = Math.max(10, Math.min(26, F / 8.5));
    if (this.gs !== s || !this.g.width) {
      this.gs = s;
      this.gx0 = 22;
      this.gy0 = C.a > 80 ? 30 : 62;
      this.gyb = C.a > 80 ? 24 : 6;
      const gw = Math.round(44 * s),
        gh = Math.round((this.gy0 + this.gyb) * s);
      this.g.width = gw;
      this.g.height = gh;
      this.g.style.width = gw + 'px';
      this.g.style.height = gh + 'px';
    }
    this.F = F;
    this.cx = W / 2;
    this.cyy = C.cy * H;
    const a = C.a * D2R;
    const hz = C.a > 80 ? -1 : this.cyy - F * Math.tan(a);
    const hp = Math.max(0, Math.min(100, (hz / H) * 100));
    this.stage.style.background =
      hz < 0
        ? COL.grass
        : `linear-gradient(180deg,#9fc3e3 0%,#d7e6f2 ${hp}%,#6f9a55 ${hp}%,${COL.grass} 100%)`;
  };
  Player.prototype.proj = function (X, Y, Z) {
    const P = this.P;
    const dx = X - P.x,
      dy0 = Y - P.y;
    const x = dx * P.c - dy0 * P.s,
      y = dx * P.s + dy0 * P.c;
    const C = P.C;
    const dy = y + C.B,
      dz = Z - C.H;
    const yc = dy * P.sa + dz * P.ca,
      zc = dy * P.ca - dz * P.sa;
    return [this.cx + (this.F * x) / zc, this.cyy - (this.F * yc) / zc, zc];
  };
  Player.prototype.draw = function (dt) {
    const S = this.S;
    if (!S) return;
    if (this.vm) {
      this.hudV();
      return;
    }
    const t = this.t,
      pz = poseAt(S, t),
      st = stateAt(S, t);
    const C = this.cam();
    if (this.lastCam !== C) {
      this.lastCam = C;
      this.gs = 0;
      this.layout();
    }
    /* camera heading làm mượt */
    let h = C.fix ? 0 : pz.h;
    if (this.camH == null || !this.play) this.camH = h;
    else {
      let d = h - this.camH;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      this.camH += d * Math.min(1, (dt || 0) * 4.5);
    }
    const ch = this.camH,
      a = C.a * D2R;
    let fx = pz.x,
      fy = pz.y;
    if (C.fix && S.focus) {
      fx = (pz.x + S.focus[0]) / 2;
      fy = (pz.y + S.focus[1]) / 2;
    }
    this.P = {
      x: fx,
      y: fy,
      c: Math.cos(ch),
      s: Math.sin(ch),
      C,
      sa: Math.sin(a),
      ca: Math.cos(a),
    };
    /* mặt đất: vẽ kết cấu quay theo xe, rồi biến đổi phối cảnh bằng matrix3d */
    const g = this.gc,
      s = this.gs,
      T = this.tex,
      gx0 = this.gx0 * s,
      gy0 = this.gy0 * s,
      k = s / T.sc,
      cs = Math.cos(ch),
      sn = Math.sin(ch);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COL.grass;
    g.fillRect(0, 0, this.g.width, this.g.height);
    const ex = s * ((T.x0 - fx) * cs - (T.y1 - fy) * sn) + gx0,
      ey = -s * ((T.x0 - fx) * sn + (T.y1 - fy) * cs) + gy0;
    g.setTransform(k * cs, -k * sn, k * sn, k * cs, ex, ey);
    g.drawImage(T.cv, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const F = this.F,
      cx = this.cx,
      cy = this.cyy,
      Kc = C.B * Math.cos(a) + C.H * Math.sin(a);
    const Hm = [
      [F, cx * Math.cos(a), cx * Kc],
      [
        0,
        cy * Math.cos(a) - F * Math.sin(a),
        cy * Kc - F * (C.B * Math.sin(a) - C.H * Math.cos(a)),
      ],
      [0, Math.cos(a), Kc],
    ];
    const A = [
      [1 / s, 0, -gx0 / s],
      [0, -1 / s, gy0 / s],
      [0, 0, 1],
    ];
    const M = [0, 1, 2].map((i) =>
      [0, 1, 2].map((j) => Hm[i][0] * A[0][j] + Hm[i][1] * A[1][j] + Hm[i][2] * A[2][j]),
    );
    const sc = 1 / M[2][2];
    this.g.style.transform = `matrix3d(${M[0][0] * sc},${M[1][0] * sc},0,${M[2][0] * sc},${M[0][1] * sc},${M[1][1] * sc},0,${M[2][1] * sc},0,0,1,0,${M[0][2] * sc},${M[1][2] * sc},0,1)`;
    /* lớp khối 3D */
    const o = this.oc,
      dpr = this.dpr;
    o.setTransform(dpr, 0, 0, dpr, 0, 0);
    o.clearRect(0, 0, this.W, this.H);
    if (C.a < 80) {
      const hz = cy - F * Math.tan(a);
      if (hz > -40) {
        const gr = o.createLinearGradient(0, hz, 0, hz + this.H * 0.22);
        gr.addColorStop(0, 'rgba(215,230,242,.85)');
        gr.addColorStop(1, 'rgba(215,230,242,0)');
        o.fillStyle = gr;
        o.fillRect(0, hz, this.W, this.H * 0.22);
      }
    }
    const B = this.boxes.slice();
    S.dyn.forEach((f) => f(t, B, st));
    carBoxes(B, pz, st, t);
    /* bóng xe */
    const shp = [
      [-1.0, -2.35],
      [1.0, -2.35],
      [1.0, 2.35],
      [-1.0, 2.35],
    ].map(([u, w]) => {
      const X = pz.x + u * Math.cos(pz.h) + w * Math.sin(pz.h),
        Y = pz.y - u * Math.sin(pz.h) + w * Math.cos(pz.h);
      return this.proj(X + 0.25, Y - 0.3, 0);
    });
    if (shp.every((p) => p[2] > 0.3)) {
      o.fillStyle = 'rgba(0,0,0,.28)';
      o.beginPath();
      shp.forEach((p, i) => (i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])));
      o.closePath();
      o.fill();
    }
    drawBoxes(this, o, B);
    this.hud(st, pz);
    if (S.extra === 'hill') this.drawHill(pz);
    const rg = this.q('input[type=range]');
    if (document.activeElement !== rg) rg.value = Math.round((t / S.dur) * 1000);
    this.q('.tm').textContent = fmt(t) + ' / ' + fmt(S.dur);
  };
  Player.prototype.hud = function (st, pz) {
    const q = this.q,
      t = this.t,
      S = this.S;
    q('.spd').textContent = Math.round(pz.v * 3.6);
    q('.gear').textContent = st.gear === 'R' ? 'lùi' : st.gear;
    q('.clk').textContent = fmt(t);
    const blink = Math.floor(t / 0.4) % 2 === 0;
    const set = (c, on, cl) => {
      const e = q(c);
      e.className = c.slice(1) + (on ? ' ' + cl : '');
    };
    set('.belt', 1, st.belt ? 'on' : 'warn');
    set('.sL', (st.sig === 'L' || st.sig === 'H') && blink, 'blink');
    set('.sR', (st.sig === 'R' || st.sig === 'H') && blink, 'blink');
    set('.sH', st.sig === 'H', 'blink');
    set('.hb', st.hb, 'warn');
    set('.lmp', st.lamp && blink, 'red');
    const sb = q('.v3-score b');
    sb.textContent = st.dq ? '—' : st.score;
    sb.className = st.score < 100 || st.dq ? 'low' : '';
    const bn = q('.v3-banner');
    bn.textContent = st.banner || '';
    bn.classList.toggle('show', !!st.banner && t - st.bannerT < 3.6);
    const cp = q('.v3-cap');
    if (cp.textContent !== (st.cap || '')) cp.textContent = st.cap || '';
    cp.classList.toggle('show', !!st.cap && t - st.capT < 5.5 && !st.end);
    const pp = q('.v3-pop');
    const sh = st.ded && t - st.dedT < 2.6;
    pp.classList.toggle('show', !!sh);
    if (sh) {
      pp.querySelector('b').textContent =
        st.ded[0] === 'TQ' ? 'TRUẤT QUYỀN' : '−' + st.ded[0] + ' ĐIỂM';
      pp.querySelector('span').textContent = st.ded[1];
    }
    const ds = q('.v3-dist');
    const SL = S.stopLine;
    if (SL && pz.li === SL.leg) {
      const dd = SL.d - pz.d;
      const show = dd > -1.5 && dd < 9 && !pz.back;
      ds.hidden = !show;
      if (show) {
        const m = Math.max(0, dd) + 0.3;
        ds.textContent = 'Đầu xe cách vạch dừng: ' + m.toFixed(1).replace('.', ',') + ' m';
        ds.className = 'v3-dist' + (pz.v < 0.05 ? (m <= 0.5 ? ' ok' : ' bad') : '');
      }
    } else ds.hidden = true;
    const en = q('.v3-end');
    const showE = !!st.end && t >= S.dur - 3.6;
    en.classList.toggle('show', showE);
    if (showE) {
      const b = en.querySelector('b');
      b.textContent = st.end.t;
      b.className = st.end.dq ? 'dq' : st.end.ok ? 'ok' : 'bad';
      en.querySelector('span').textContent =
        st.end.s + (st.dq ? '' : ' · Điểm còn lại: ' + st.score);
    }
    if (st.step !== this.lastStep) {
      this.lastStep = st.step;
      this.root.querySelectorAll('.v3-steps li').forEach((li, i) => {
        li.className = i === st.step ? 'cur' : i < st.step ? 'done' : '';
      });
    }
    const dedSet = new Set(
      S.ev.filter((e) => (e.ded || e.stop) && e.t <= t).map((e) => (e.ded ? e.ded[1] : e.stop)),
    );
    this.root.querySelectorAll('.v3-errs tr[data-e]').forEach((tr) => {
      const k = tr.dataset.e;
      let hit = false;
      dedSet.forEach((x) => {
        if (k.startsWith(x.slice(0, 22)) || x.startsWith(k.slice(0, 22))) hit = true;
      });
      tr.classList.toggle('hit', hit);
    });
  };
  Player.prototype.drawHill = function (pz) {
    const c = this.hill,
      W = c.clientWidth || 200,
      H = c.clientHeight || 84,
      d = this.dpr;
    if (c.width !== Math.round(W * d)) {
      c.width = Math.round(W * d);
      c.height = Math.round(H * d);
    }
    const x = c.getContext('2d');
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, W, H);
    const y0 = 5,
      y1 = 55;
    const hy = (y) =>
      y < 13
        ? 0
        : y < 30
          ? 1.4 * ((y - 13) / 17)
          : y < 36
            ? 1.4
            : y < 48
              ? 1.4 * (1 - (y - 36) / 12)
              : 0;
    const X = (y) => 8 + ((y - y0) / (y1 - y0)) * (W - 16),
      Y = (h) => H - 14 - (h / 1.6) * (H - 36);
    x.strokeStyle = '#cfd5de';
    x.lineWidth = 3;
    x.beginPath();
    for (let y = y0; y <= y1; y += 0.5) {
      const px = X(y),
        py = Y(hy(y));
      if (y === y0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.stroke();
    x.strokeStyle = '#fff';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(X(26), Y(hy(26)) - 9);
    x.lineTo(X(26), Y(hy(26)) + 3);
    x.stroke();
    const cy = pz.y,
      ang = Math.atan2(Y(hy(cy + 1)) - Y(hy(cy - 1)), X(cy + 1) - X(cy - 1));
    x.save();
    x.translate(X(cy), Y(hy(cy)));
    x.rotate(ang);
    x.fillStyle = '#f2f3f5';
    x.fillRect(-14, -9, 28, 7);
    x.fillStyle = '#2c3440';
    x.fillRect(-6, -14, 14, 5);
    x.fillStyle = '#111';
    x.beginPath();
    x.arc(-9, -1.5, 3, 0, 7);
    x.arc(9, -1.5, 3, 0, 7);
    x.fill();
    x.restore();
    x.fillStyle = '#fff';
    x.font = '600 11px system-ui,sans-serif';
    x.fillText('Mặt cắt dốc', 8, 14);
  };

  /* bộ dựng đạo cụ */
  function mkKit(B) {
    const K = {
      post(x, y, h, col, w) {
        B.push(boxYaw(x, y, h / 2, w || 0.05, w || 0.05, h / 2, 0, col || '#9aa3ad'));
      },
      sign(x, y, lines, bg, fg, face) {
        const yaw = face == null ? Math.PI : face;
        K.post(x, y, 2.0);
        B.push(
          boxYaw(x, y, 2.35, 0.72, 0.03, 0.42, yaw, bg, {
            lab: { face: '+v', lines, fg: fg || '#fff', bg },
          }),
        );
      },
      light(x, y, face) {
        const yaw = face == null ? Math.PI : face;
        K.post(x, y, 2.6, '#3a3f45', 0.07);
        const hs = boxYaw(x, y, 2.95, 0.22, 0.16, 0.55, yaw, '#22262b');
        B.push(hs);
        return (BB, stt) => {
          if (!BB) return;
          ['red', 'yellow', 'green'].forEach((c, i) => {
            const on = stt === c;
            const cs = Math.cos(yaw),
              sn = Math.sin(yaw);
            BB.push(
              boxYaw(
                x + sn * 0.17,
                y + cs * 0.17,
                3.32 - i * 0.36,
                0.13,
                0.02,
                0.13,
                yaw,
                on
                  ? { red: '#ff3b30', yellow: '#ffcc00', green: '#34c759' }[c]
                  : { red: '#4a1715', yellow: '#4a3d10', green: '#163a20' }[c],
                { em: on },
              ),
            );
          });
        };
      },
      walker() {
        return (BB, x, y, moving) => {
          const sw = moving ? Math.sin(performance.now() / 160) * 0.12 : 0;
          BB.push(boxYaw(x - 0.1, y + sw, 0.42, 0.08, 0.09, 0.42, Math.PI / 2, '#2d3a55'));
          BB.push(boxYaw(x + 0.1, y - sw, 0.42, 0.08, 0.09, 0.42, Math.PI / 2, '#2d3a55'));
          BB.push(boxYaw(x, y, 1.15, 0.24, 0.14, 0.32, Math.PI / 2, '#d9612a'));
          BB.push(boxYaw(x, y, 1.62, 0.12, 0.12, 0.13, Math.PI / 2, '#e9b892'));
        };
      },
      strip(x, y0, y1, w) {
        B.push(
          Box(
            [x, (y0 + y1) / 2, 0.05],
            [w / 2, 0, 0],
            [0, (y1 - y0) / 2, 0],
            [0, 0, 0.05],
            '#d8d2c4',
          ),
        );
      },
      posts(list) {
        list.forEach(([x, y]) => {
          B.push(boxYaw(x, y, 0.3, 0.06, 0.06, 0.3, 0, '#e8e8e8'));
          B.push(boxYaw(x, y, 0.85, 0.06, 0.06, 0.25, 0, '#d9302c'));
        });
      },
      lamp(x, y) {
        K.post(x, y, 1.6, '#3a3f45', 0.05);
        return (BB, on) =>
          BB.push(
            boxYaw(x, y, 1.75, 0.14, 0.14, 0.14, 0, on ? '#3ddc84' : '#3b4a40', { em: !!on }),
          );
      },
      wall(ax, ay, bx, by, h) {
        const L = Math.hypot(bx - ax, by - ay),
          yaw = Math.atan2(bx - ax, by - ay),
          n = Math.ceil(L / 12);
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          B.push(
            boxYaw(
              ax + (bx - ax) * u,
              ay + (by - ay) * u,
              h / 2,
              0.08,
              L / n / 2 - 0.05,
              h / 2,
              yaw,
              i % 2 ? '#8fa4b8' : '#9db1c4',
            ),
          );
        }
      },
      trees(x, y0, y1, step) {
        for (let y = y0; y <= y1; y += step) {
          const j = Math.sin(y * 12.9) * 1.5;
          B.push(boxYaw(x + j, y, 0.9, 0.15, 0.15, 0.9, 0, '#6b4a2e'));
          B.push(boxYaw(x + j, y, 2.6, 1.25, 1.25, 1.0, y * 0.37, '#3f7a35'));
        }
      },
      railBox(y, ax, bx) {
        B.push(
          Box(
            [(ax + bx) / 2, y - 0.72, 0.04],
            [(bx - ax) / 2, 0, 0],
            [0, 0.05, 0],
            [0, 0, 0.04],
            '#c4c7cb',
          ),
        );
        B.push(
          Box(
            [(ax + bx) / 2, y + 0.72, 0.04],
            [(bx - ax) / 2, 0, 0],
            [0, 0.05, 0],
            [0, 0, 0.04],
            '#c4c7cb',
          ),
        );
      },
      barrier(x, y) {
        K.post(x, y, 1.1, '#d9302c', 0.09);
        for (let i = 0; i < 5; i++)
          B.push(boxYaw(x, y, 1.3 + i * 0.6, 0.05, 0.05, 0.3, 0, i % 2 ? '#d9302c' : '#f2f2f2'));
      },
      cross(x, y) {
        K.post(x, y, 2.1, '#9aa3ad');
        B.push(boxYaw(x, y, 2.35, 0.75, 0.025, 0.13, Math.PI + 0.6, '#f2f2f2'));
        B.push(boxYaw(x, y, 2.35, 0.75, 0.025, 0.13, Math.PI - 0.6, '#d9302c'));
      },
    };
    return K;
  }

  function carBoxes(B, p, st, t) {
    const h = p.h,
      cs = Math.cos(h),
      sn = Math.sin(h);
    const W = (u, w, z) => [p.x + u * cs + w * sn, p.y - u * sn + w * cs, z];
    const ax = [cs, -sn, 0],
      ay = [sn, cs, 0];
    const bx = (u, w, z, hx, hy, hz, col, o) =>
      B.push(
        Box(
          W(u, w, z),
          ax.map((v) => v * hx),
          ay.map((v) => v * hy),
          [0, 0, hz],
          col,
          o,
        ),
      );
    const blink = Math.floor(t / 0.4) % 2 === 0,
      L = (st.sig === 'L' || st.sig === 'H') && blink,
      R = (st.sig === 'R' || st.sig === 'H') && blink,
      brake = p.v < 0.05 || p.decel;
    [
      [-0.84, 1.35],
      [0.84, 1.35],
      [-0.84, -1.35],
      [0.84, -1.35],
    ].forEach(([u, w]) => bx(u, w, 0.32, 0.12, 0.31, 0.31, '#1b1d20'));
    bx(0, 0, 0.6, 0.88, 2.2, 0.3, '#eef0f3', { car: 1 });
    bx(0, 1.55, 0.93, 0.84, 0.62, 0.05, '#e6e9ed');
    bx(0, -1.75, 0.93, 0.84, 0.42, 0.05, '#e6e9ed');
    bx(0, -0.2, 1.16, 0.79, 1.0, 0.24, '#2a323d', { fc: { '+w': '#f3f4f6' } });
    bx(-0.93, 0.75, 1.0, 0.06, 0.1, 0.06, '#eef0f3');
    bx(0.93, 0.75, 1.0, 0.06, 0.1, 0.06, '#eef0f3');
    bx(-0.6, -2.21, 0.74, 0.2, 0.012, 0.07, brake ? '#ff3030' : '#a3171d', { em: brake });
    bx(0.6, -2.21, 0.74, 0.2, 0.012, 0.07, brake ? '#ff3030' : '#a3171d', { em: brake });
    bx(-0.82, -2.21, 0.6, 0.07, 0.012, 0.05, L ? '#ffb020' : '#6b4a12', { em: L });
    bx(0.82, -2.21, 0.6, 0.07, 0.012, 0.05, R ? '#ffb020' : '#6b4a12', { em: R });
    bx(-0.82, 2.21, 0.62, 0.08, 0.012, 0.05, L ? '#ffb020' : '#6b4a12', { em: L });
    bx(0.82, 2.21, 0.62, 0.08, 0.012, 0.05, R ? '#ffb020' : '#6b4a12', { em: R });
    bx(-0.6, 2.21, 0.72, 0.2, 0.012, 0.06, '#fff6d8', { em: 1 });
    bx(0.6, 2.21, 0.72, 0.2, 0.012, 0.06, '#fff6d8', { em: 1 });
    if (p.back) {
      bx(-0.3, -2.21, 0.6, 0.08, 0.012, 0.04, '#ffffff', { em: 1 });
      bx(0.3, -2.21, 0.6, 0.08, 0.012, 0.04, '#ffffff', { em: 1 });
    }
    bx(0, -2.21, 0.46, 0.27, 0.008, 0.08, '#f6f6f6', {
      lab: { face: '-v', lines: ['SÁT HẠCH'], fg: '#1d4f9e', bg: '#f6f6f6' },
    });
    bx(0, 0.1, 1.45, 0.32, 0.18, 0.045, '#1d4f9e', {
      lab: { face: '-v', lines: ['SÁT HẠCH'], fg: '#fff', bg: '#1d4f9e' },
    });
    if (st.lamp && blink) bx(0, -0.55, 1.45, 0.1, 0.1, 0.06, '#ff2020', { em: 1 });
  }

  function drawBoxes(P, o, B) {
    const faces = [];
    const cp = P.proj.bind(P);
    const C = P.P.C;
    /* vị trí camera (thế giới) */
    const camX = P.P.x + -C.B * P.P.s,
      camY = P.P.y + -C.B * P.P.c,
      camZ = C.H;
    for (const b of B) {
      const { c, u, v, w } = b;
      const cr = [];
      let ok = true;
      for (let i = 0; i < 8; i++) {
        const su = i & 1 ? 1 : -1,
          sv = i & 2 ? 1 : -1,
          sw = i & 4 ? 1 : -1;
        const X = c[0] + su * u[0] + sv * v[0] + sw * w[0],
          Y = c[1] + su * u[1] + sv * v[1] + sw * w[1],
          Z = c[2] + su * u[2] + sv * v[2] + sw * w[2];
        const p = cp(X, Y, Z);
        if (p[2] < 0.35) {
          ok = false;
          break;
        }
        cr.push(p);
      }
      if (!ok) continue;
      const F = [
        ['+u', [1, 3, 7, 5], u],
        ['-u', [0, 4, 6, 2], u.map((x) => -x)],
        ['+v', [2, 6, 7, 3], v],
        ['-v', [0, 1, 5, 4], v.map((x) => -x)],
        ['+w', [4, 5, 7, 6], w],
        ['-w', [0, 2, 3, 1], w.map((x) => -x)],
      ];
      for (const [nm, ix, n] of F) {
        const ln = Math.hypot(n[0], n[1], n[2]) || 1;
        const nn = [n[0] / ln, n[1] / ln, n[2] / ln];
        const fc = [c[0] + n[0], c[1] + n[1], c[2] + n[2]];
        if (nn[0] * (fc[0] - camX) + nn[1] * (fc[1] - camY) + nn[2] * (fc[2] - camZ) >= 0) continue;
        if (nm === '-w') continue;
        const pts = ix.map((i) => cr[i]);
        const dep = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4;
        const col = (b.o.fc && b.o.fc[nm]) || b.col;
        let lq = null;
        if (b.o.lab && b.o.lab.face === nm) {
          const top = ix
              .filter((i) => i & 4)
              .map((i) => cr[i])
              .sort((a, b) => a[0] - b[0]),
            bot = ix
              .filter((i) => !(i & 4))
              .map((i) => cr[i])
              .sort((a, b) => a[0] - b[0]);
          lq = [top[0], top[1], bot[0]];
        }
        faces.push({ pts, dep, fill: shade(col, nn, b.o.em), lab: lq ? b.o.lab : null, lq });
      }
    }
    faces.sort((a, b) => b.dep - a.dep);
    for (const f of faces) {
      o.fillStyle = f.fill;
      o.beginPath();
      f.pts.forEach((p, i) => (i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])));
      o.closePath();
      o.fill();
      if (f.lab) {
        const [p0, p1, p3] = f.lq;
        const w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]),
          h = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
        if (w > 14 && h > 7) {
          o.save();
          o.setTransform(
            (P.dpr * (p1[0] - p0[0])) / 100,
            (P.dpr * (p1[1] - p0[1])) / 100,
            (P.dpr * (p3[0] - p0[0])) / 50,
            (P.dpr * (p3[1] - p0[1])) / 50,
            P.dpr * p0[0],
            P.dpr * p0[1],
          );
          const n = f.lab.lines.length;
          o.fillStyle = f.lab.fg;
          o.textAlign = 'center';
          o.textBaseline = 'middle';
          o.font = `800 ${n > 1 ? 17 : 20}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;
          f.lab.lines.forEach((s, i) => {
            o.fillText(s, 50, 25 + (i - (n - 1) / 2) * 18, 94);
          });
          o.restore();
        }
      }
    }
  }

  window.SAHINH3D = {
    mount(el) {
      return new Player(el);
    },
    CLIPS,
  };
})();