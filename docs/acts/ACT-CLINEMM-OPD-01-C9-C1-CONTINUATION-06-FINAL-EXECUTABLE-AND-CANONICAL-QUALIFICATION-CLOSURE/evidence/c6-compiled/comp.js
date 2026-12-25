// Dafny program opd01c9c1c6.harness.dfy compiled into JavaScript
// Copyright by the contributors to the Dafny Project
// SPDX-License-Identifier: MIT

const BigNumber = require('bignumber.js');
BigNumber.config({ MODULO_MODE: BigNumber.EUCLID })
let _dafny = (function() {
  let $module = {};
  $module.areEqual = function(a, b) {
    if (typeof a === 'string' && b instanceof _dafny.Seq) {
      // Seq.equals(string) works as expected,
      // and the catch-all else block handles that direction.
      // But the opposite direction doesn't work; handle it here.
      return b.equals(a);
    } else if (typeof a === 'number' && BigNumber.isBigNumber(b)) {
      // This conditional would be correct even without the `typeof a` part,
      // but in most cases it's probably faster to short-circuit on a `typeof`
      // than to call `isBigNumber`. (But it remains to properly test this.)
      return b.isEqualTo(a);
    } else if (typeof a !== 'object' || a === null || b === null) {
      return a === b;
    } else if (BigNumber.isBigNumber(a)) {
      return a.isEqualTo(b);
    } else if (a._tname !== undefined || (Array.isArray(a) && a.constructor.name == "Array")) {
      return a === b;  // pointer equality
    } else {
      return a.equals(b);  // value-type equality
    }
  }
  $module.toString = function(a) {
    if (a === null) {
      return "null";
    } else if (typeof a === "number") {
      return a.toFixed();
    } else if (BigNumber.isBigNumber(a)) {
      return a.toFixed();
    } else if (a._tname !== undefined) {
      return a._tname;
    } else {
      return a.toString();
    }
  }
  $module.escapeCharacter = function(cp) {
    let s = String.fromCodePoint(cp.value)
    switch (s) {
      case '\n': return "\\n";
      case '\r': return "\\r";
      case '\t': return "\\t";
      case '\0': return "\\0";
      case '\'': return "\\'";
      case '\"': return "\\\"";
      case '\\': return "\\\\";
      default: return s;
    };
  }
  $module.NewObject = function() {
    return { _tname: "object" };
  }
  $module.InstanceOfTrait = function(obj, trait) {
    return obj._parentTraits !== undefined && obj._parentTraits().includes(trait);
  }
  $module.Rtd_bool = class {
    static get Default() { return false; }
  }
  $module.Rtd_char = class {
    static get Default() { return 'D'; }  // See CharType.DefaultValue in Dafny source code
  }
  $module.Rtd_codepoint = class {
    static get Default() { return new _dafny.CodePoint('D'.codePointAt(0)); }
  }
  $module.Rtd_int = class {
    static get Default() { return BigNumber(0); }
  }
  $module.Rtd_number = class {
    static get Default() { return 0; }
  }
  $module.Rtd_ref = class {
    static get Default() { return null; }
  }
  $module.Rtd_array = class {
    static get Default() { return []; }
  }
  $module.ZERO = new BigNumber(0);
  $module.ONE = new BigNumber(1);
  $module.NUMBER_LIMIT = new BigNumber(0x20).multipliedBy(0x1000000000000);  // 2^53
  $module.Tuple = class Tuple extends Array {
    constructor(...elems) {
      super(...elems);
    }
    toString() {
      return "(" + arrayElementsToString(this) + ")";
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      for (let i = 0; i < this.length; i++) {
        if (!_dafny.areEqual(this[i], other[i])) {
          return false;
        }
      }
      return true;
    }
    static Default(...values) {
      return Tuple.of(...values);
    }
    static Rtd(...rtdArgs) {
      return {
        Default: Tuple.from(rtdArgs, rtd => rtd.Default)
      };
    }
  }
  $module.Set = class Set extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return Set.Empty;
    }
    toString() {
      return "{" + arrayElementsToString(this) + "}";
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new Set();
      }
      return this._empty;
    }
    static fromElements(...elmts) {
      let s = new Set();
      for (let k of elmts) {
        s.add(k);
      }
      return s;
    }
    contains(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i], k)) {
          return true;
        }
      }
      return false;
    }
    add(k) {  // mutates the Set; use only during construction
      if (!this.contains(k)) {
        this.push(k);
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let e of this) {
        if (!other.contains(e)) {
          return false;
        }
      }
      return true;
    }
    get Elements() {
      return this;
    }
    Union(that) {
      if (this.length === 0) {
        return that;
      } else if (that.length === 0) {
        return this;
      } else {
        let s = Set.of(...this);
        for (let k of that) {
          s.add(k);
        }
        return s;
      }
    }
    Intersect(that) {
      if (this.length === 0) {
        return this;
      } else if (that.length === 0) {
        return that;
      } else {
        let s = new Set();
        for (let k of this) {
          if (that.contains(k)) {
            s.push(k);
          }
        }
        return s;
      }
    }
    Difference(that) {
      if (this.length == 0 || that.length == 0) {
        return this;
      } else {
        let s = new Set();
        for (let k of this) {
          if (!that.contains(k)) {
            s.push(k);
          }
        }
        return s;
      }
    }
    IsDisjointFrom(that) {
      for (let k of this) {
        if (that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    IsSubsetOf(that) {
      if (that.length < this.length) {
        return false;
      }
      for (let k of this) {
        if (!that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    IsProperSubsetOf(that) {
      if (that.length <= this.length) {
        return false;
      }
      for (let k of this) {
        if (!that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    get AllSubsets() {
      return this.AllSubsets_();
    }
    *AllSubsets_() {
      // Start by putting all set elements into a list, but don't include null
      let elmts = Array.of(...this);
      let n = elmts.length;
      let which = new Array(n);
      which.fill(false);
      let a = [];
      while (true) {
        yield Set.of(...a);
        // "add 1" to "which", as if doing a carry chain.  For every digit changed, change the membership of the corresponding element in "a".
        let i = 0;
        for (; i < n && which[i]; i++) {
          which[i] = false;
          // remove elmts[i] from a
          for (let j = 0; j < a.length; j++) {
            if (_dafny.areEqual(a[j], elmts[i])) {
              // move the last element of a into slot j
              a[j] = a[-1];
              a.pop();
              break;
            }
          }
        }
        if (i === n) {
          // we have cycled through all the subsets
          break;
        }
        which[i] = true;
        a.push(elmts[i]);
      }
    }
  }
  $module.MultiSet = class MultiSet extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return MultiSet.Empty;
    }
    toString() {
      let s = "multiset{";
      let sep = "";
      for (let e of this) {
        let [k, n] = e;
        let ks = _dafny.toString(k);
        while (!n.isZero()) {
          n = n.minus(1);
          s += sep + ks;
          sep = ", ";
        }
      }
      s += "}";
      return s;
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new MultiSet();
      }
      return this._empty;
    }
    static fromElements(...elmts) {
      let s = new MultiSet();
      for (let e of elmts) {
        s.add(e, _dafny.ONE);
      }
      return s;
    }
    static FromArray(arr) {
      let s = new MultiSet();
      for (let e of arr) {
        s.add(e, _dafny.ONE);
      }
      return s;
    }
    cardinality() {
      let c = _dafny.ZERO;
      for (let e of this) {
        let [k, n] = e;
        c = c.plus(n);
      }
      return c;
    }
    clone() {
      let s = new MultiSet();
      for (let e of this) {
        let [k, n] = e;
        s.push([k, n]);  // make sure to create a new array [k, n] here
      }
      return s;
    }
    findIndex(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i][0], k)) {
          return i;
        }
      }
      return this.length;
    }
    get(k) {
      let i = this.findIndex(k);
      if (i === this.length) {
        return _dafny.ZERO;
      } else {
        return this[i][1];
      }
    }
    contains(k) {
      return !this.get(k).isZero();
    }
    add(k, n) {
      let i = this.findIndex(k);
      if (i === this.length) {
        this.push([k, n]);
      } else {
        let m = this[i][1];
        this[i] = [k, m.plus(n)];
      }
    }
    update(k, n) {
      let i = this.findIndex(k);
      if (i < this.length && this[i][1].isEqualTo(n)) {
        return this;
      } else if (i === this.length && n.isZero()) {
        return this;
      } else if (i === this.length) {
        let m = this.slice();
        m.push([k, n]);
        return m;
      } else {
        let m = this.slice();
        m[i] = [k, n];
        return m;
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      for (let e of this) {
        let [k, n] = e;
        let m = other.get(k);
        if (!n.isEqualTo(m)) {
          return false;
        }
      }
      return this.cardinality().isEqualTo(other.cardinality());
    }
    get Elements() {
      return this.Elements_();
    }
    *Elements_() {
      for (let i = 0; i < this.length; i++) {
        let [k, n] = this[i];
        while (!n.isZero()) {
          yield k;
          n = n.minus(1);
        }
      }
    }
    get UniqueElements() {
      return this.UniqueElements_();
    }
    *UniqueElements_() {
      for (let e of this) {
        let [k, n] = e;
        if (!n.isZero()) {
          yield k;
        }
      }
    }
    Union(that) {
      if (this.length === 0) {
        return that;
      } else if (that.length === 0) {
        return this;
      } else {
        let s = this.clone();
        for (let e of that) {
          let [k, n] = e;
          s.add(k, n);
        }
        return s;
      }
    }
    Intersect(that) {
      if (this.length === 0) {
        return this;
      } else if (that.length === 0) {
        return that;
      } else {
        let s = new MultiSet();
        for (let e of this) {
          let [k, n] = e;
          let m = that.get(k);
          if (!m.isZero()) {
            s.push([k, m.isLessThan(n) ? m : n]);
          }
        }
        return s;
      }
    }
    Difference(that) {
      if (this.length === 0 || that.length === 0) {
        return this;
      } else {
        let s = new MultiSet();
        for (let e of this) {
          let [k, n] = e;
          let d = n.minus(that.get(k));
          if (d.isGreaterThan(0)) {
            s.push([k, d]);
          }
        }
        return s;
      }
    }
    IsDisjointFrom(that) {
      let intersection = this.Intersect(that);
      return intersection.cardinality().isZero();
    }
    IsSubsetOf(that) {
      for (let e of this) {
        let [k, n] = e;
        let m = that.get(k);
        if (!n.isLessThanOrEqualTo(m)) {
          return false;
        }
      }
      return true;
    }
    IsProperSubsetOf(that) {
      return this.IsSubsetOf(that) && this.cardinality().isLessThan(that.cardinality());
    }
  }
  $module.CodePoint = class CodePoint {
    constructor(value) {
      this.value = value
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      return this.value === other.value
    }
    isLessThan(other) {
      return this.value < other.value
    }
    isLessThanOrEqual(other) {
      return this.value <= other.value
    }
    toString() {
      return "'" + $module.escapeCharacter(this) + "'";
    }
    static isCodePoint(i) {
      return (
        (_dafny.ZERO.isLessThanOrEqualTo(i) && i.isLessThan(new BigNumber(0xD800))) ||
        (new BigNumber(0xE000).isLessThanOrEqualTo(i) && i.isLessThan(new BigNumber(0x11_0000))))
    }
  }
  $module.Seq = class Seq extends Array {
    constructor(...elems) {
      super(...elems);
    }
    static get Default() {
      return Seq.of();
    }
    static Create(n, init) {
      return Seq.from({length: n}, (_, i) => init(new BigNumber(i)));
    }
    static UnicodeFromString(s) {
      return new Seq(...([...s].map(c => new _dafny.CodePoint(c.codePointAt(0)))))
    }
    toString() {
      return "[" + arrayElementsToString(this) + "]";
    }
    toVerbatimString(asLiteral) {
      if (asLiteral) {
        return '"' + this.map(c => _dafny.escapeCharacter(c)).join("") + '"';
      } else {
        return this.map(c => String.fromCodePoint(c.value)).join("");
      }
    }
    static update(s, i, v) {
      if (typeof s === "string") {
        let p = s.slice(0, i);
        let q = s.slice(i.toNumber() + 1);
        return p.concat(v, q);
      } else {
        let t = s.slice();
        t[i] = v;
        return t;
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let i = 0; i < this.length; i++) {
        if (!_dafny.areEqual(this[i], other[i])) {
          return false;
        }
      }
      return true;
    }
    static contains(s, k) {
      if (typeof s === "string") {
        return s.includes(k);
      } else {
        for (let x of s) {
          if (_dafny.areEqual(x, k)) {
            return true;
          }
        }
        return false;
      }
    }
    get Elements() {
      return this;
    }
    get UniqueElements() {
      return _dafny.Set.fromElements(...this);
    }
    static Concat(a, b) {
      if (typeof a === "string" || typeof b === "string") {
        // string concatenation, so make sure both operands are strings before concatenating
        if (typeof a !== "string") {
          // a must be a Seq
          a = a.join("");
        }
        if (typeof b !== "string") {
          // b must be a Seq
          b = b.join("");
        }
        return a + b;
      } else {
        // ordinary concatenation
        let r = Seq.of(...a);
        r.push(...b);
        return r;
      }
    }
    static JoinIfPossible(x) {
      try { return x.join(""); } catch(_error) { return x; }
    }
    static IsPrefixOf(a, b) {
      if (b.length < a.length) {
        return false;
      }
      for (let i = 0; i < a.length; i++) {
        if (!_dafny.areEqual(a[i], b[i])) {
          return false;
        }
      }
      return true;
    }
    static IsProperPrefixOf(a, b) {
      if (b.length <= a.length) {
        return false;
      }
      for (let i = 0; i < a.length; i++) {
        if (!_dafny.areEqual(a[i], b[i])) {
          return false;
        }
      }
      return true;
    }
  }
  $module.Map = class Map extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return Map.of();
    }
    toString() {
      return "map[" + this.map(maplet => _dafny.toString(maplet[0]) + " := " + _dafny.toString(maplet[1])).join(", ") + "]";
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new Map();
      }
      return this._empty;
    }
    findIndex(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i][0], k)) {
          return i;
        }
      }
      return this.length;
    }
    get(k) {
      let i = this.findIndex(k);
      if (i === this.length) {
        return undefined;
      } else {
        return this[i][1];
      }
    }
    contains(k) {
      return this.findIndex(k) < this.length;
    }
    update(k, v) {
      let m = this.slice();
      m.updateUnsafe(k, v);
      return m;
    }
    // Similar to update, but make the modification in-place.
    // Meant to be used in the map constructor.
    updateUnsafe(k, v) {
      let m = this;
      let i = m.findIndex(k);
      m[i] = [k, v];
      return m;
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let e of this) {
        let [k, v] = e;
        let w = other.get(k);
        if (w === undefined || !_dafny.areEqual(v, w)) {
          return false;
        }
      }
      return true;
    }
    get Keys() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.push(k);
      }
      return s;
    }
    get Values() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.add(v);
      }
      return s;
    }
    get Items() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.push(_dafny.Tuple.of(k, v));
      }
      return s;
    }
    Merge(that) {
      let m = that.slice();
      for (let e of this) {
        let [k, v] = e;
        let i = m.findIndex(k);
        if (i == m.length) {
          m[i] = [k, v];
        }
      }
      return m;
    }
    Subtract(keys) {
      if (this.length === 0 || keys.length === 0) {
        return this;
      }
      let m = new Map();
      for (let e of this) {
        let [k, v] = e;
        if (!keys.contains(k)) {
          m[m.length] = e;
        }
      }
      return m;
    }
  }
  $module.newArray = function(initValue, ...dims) {
    return { dims: dims, elmts: buildArray(initValue, ...dims) };
  }
  $module.BigOrdinal = class BigOrdinal {
    static get Default() {
      return _dafny.ZERO;
    }
    static IsLimit(ord) {
      return ord.isZero();
    }
    static IsSucc(ord) {
      return ord.isGreaterThan(0);
    }
    static Offset(ord) {
      return ord;
    }
    static IsNat(ord) {
      return true;  // at run time, every ORDINAL is a natural number
    }
  }
  $module.BigRational = class BigRational {
    static get ZERO() {
      if (this._zero === undefined) {
        this._zero = new BigRational(_dafny.ZERO);
      }
      return this._zero;
    }
    constructor (n, d) {
      // requires d === undefined || 1 <= d
      this.num = n;
      this.den = d === undefined ? _dafny.ONE : d;
      // invariant 1 <= den || (num == 0 && den == 0)
    }
    static get Default() {
      return _dafny.BigRational.ZERO;
    }
    // We need to deal with the special case `num == 0 && den == 0`, because
    // that's what C#'s default struct constructor will produce for BigRational. :(
    // To deal with it, we ignore `den` when `num` is 0.
    toString() {
      if (this.num.isZero() || this.den.isEqualTo(1)) {
        return this.num.toFixed() + ".0";
      }
      let answer = this.dividesAPowerOf10(this.den);
      if (answer !== undefined) {
        let n = this.num.multipliedBy(answer[0]);
        let log10 = answer[1];
        let sign, digits;
        if (this.num.isLessThan(0)) {
          sign = "-"; digits = n.negated().toFixed();
        } else {
          sign = ""; digits = n.toFixed();
        }
        if (log10 < digits.length) {
          let digitCount = digits.length - log10;
          return sign + digits.slice(0, digitCount) + "." + digits.slice(digitCount);
        } else {
          return sign + "0." + "0".repeat(log10 - digits.length) + digits;
        }
      } else {
        return "(" + this.num.toFixed() + ".0 / " + this.den.toFixed() + ".0)";
      }
    }
    isPowerOf10(x) {
      if (x.isZero()) {
        return undefined;
      }
      let log10 = 0;
      while (true) {  // invariant: x != 0 && x * 10^log10 == old(x)
        if (x.isEqualTo(1)) {
          return log10;
        } else if (x.mod(10).isZero()) {
          log10++;
          x = x.dividedToIntegerBy(10);
        } else {
          return undefined;
        }
      }
    }
    dividesAPowerOf10(i) {
      let factor = _dafny.ONE;
      let log10 = 0;
      if (i.isLessThanOrEqualTo(_dafny.ZERO)) {
        return undefined;
      }

      // invariant: 1 <= i && i * 10^log10 == factor * old(i)
      while (i.mod(10).isZero()) {
        i = i.dividedToIntegerBy(10);
       log10++;
      }

      while (i.mod(5).isZero()) {
        i = i.dividedToIntegerBy(5);
        factor = factor.multipliedBy(2);
        log10++;
      }
      while (i.mod(2).isZero()) {
        i = i.dividedToIntegerBy(2);
        factor = factor.multipliedBy(5);
        log10++;
      }

      if (i.isEqualTo(_dafny.ONE)) {
        return [factor, log10];
      } else {
        return undefined;
      }
    }
    toBigNumber() {
      if (this.num.isZero() || this.den.isEqualTo(1)) {
        return this.num;
      } else if (this.num.isGreaterThan(0)) {
        return this.num.dividedToIntegerBy(this.den);
      } else {
        return this.num.minus(this.den).plus(1).dividedToIntegerBy(this.den);
      }
    }
    isInteger() {
      return this.equals(new _dafny.BigRational(this.toBigNumber(), _dafny.ONE));
    }
    // Returns values such that aa/dd == a and bb/dd == b.
    normalize(b) {
      let a = this;
      let aa, bb, dd;
      if (a.num.isZero()) {
        aa = a.num;
        bb = b.num;
        dd = b.den;
      } else if (b.num.isZero()) {
        aa = a.num;
        dd = a.den;
        bb = b.num;
      } else {
        let gcd = BigNumberGcd(a.den, b.den);
        let xx = a.den.dividedToIntegerBy(gcd);
        let yy = b.den.dividedToIntegerBy(gcd);
        // We now have a == a.num / (xx * gcd) and b == b.num / (yy * gcd).
        aa = a.num.multipliedBy(yy);
        bb = b.num.multipliedBy(xx);
        dd = a.den.multipliedBy(yy);
      }
      return [aa, bb, dd];
    }
    compareTo(that) {
      // simple things first
      let asign = this.num.isZero() ? 0 : this.num.isLessThan(0) ? -1 : 1;
      let bsign = that.num.isZero() ? 0 : that.num.isLessThan(0) ? -1 : 1;
      if (asign < 0 && 0 <= bsign) {
        return -1;
      } else if (asign <= 0 && 0 < bsign) {
        return -1;
      } else if (bsign < 0 && 0 <= asign) {
        return 1;
      } else if (bsign <= 0 && 0 < asign) {
        return 1;
      }
      let [aa, bb, dd] = this.normalize(that);
      if (aa.isLessThan(bb)) {
        return -1;
      } else if (aa.isEqualTo(bb)){
        return 0;
      } else {
        return 1;
      }
    }
    equals(that) {
      return this.compareTo(that) === 0;
    }
    isLessThan(that) {
      return this.compareTo(that) < 0;
    }
    isAtMost(that) {
      return this.compareTo(that) <= 0;
    }
    plus(b) {
      let [aa, bb, dd] = this.normalize(b);
      return new BigRational(aa.plus(bb), dd);
    }
    minus(b) {
      let [aa, bb, dd] = this.normalize(b);
      return new BigRational(aa.minus(bb), dd);
    }
    negated() {
      return new BigRational(this.num.negated(), this.den);
    }
    multipliedBy(b) {
      return new BigRational(this.num.multipliedBy(b.num), this.den.multipliedBy(b.den));
    }
    dividedBy(b) {
      let a = this;
      // Compute the reciprocal of b
      let bReciprocal;
      if (b.num.isGreaterThan(0)) {
        bReciprocal = new BigRational(b.den, b.num);
      } else {
        // this is the case b.num < 0
        bReciprocal = new BigRational(b.den.negated(), b.num.negated());
      }
      return a.multipliedBy(bReciprocal);
    }
  }
  $module.EuclideanDivisionNumber = function(a, b) {
    if (0 <= a) {
      if (0 <= b) {
        // +a +b: a/b
        return Math.floor(a / b);
      } else {
        // +a -b: -(a/(-b))
        return -Math.floor(a / -b);
      }
    } else {
      if (0 <= b) {
        // -a +b: -((-a-1)/b) - 1
        return -Math.floor((-a-1) / b) - 1;
      } else {
        // -a -b: ((-a-1)/(-b)) + 1
        return Math.floor((-a-1) / -b) + 1;
      }
    }
  }
  $module.EuclideanDivision = function(a, b) {
    if (a.isGreaterThanOrEqualTo(0)) {
      if (b.isGreaterThanOrEqualTo(0)) {
        // +a +b: a/b
        return a.dividedToIntegerBy(b);
      } else {
        // +a -b: -(a/(-b))
        return a.dividedToIntegerBy(b.negated()).negated();
      }
    } else {
      if (b.isGreaterThanOrEqualTo(0)) {
        // -a +b: -((-a-1)/b) - 1
        return a.negated().minus(1).dividedToIntegerBy(b).negated().minus(1);
      } else {
        // -a -b: ((-a-1)/(-b)) + 1
        return a.negated().minus(1).dividedToIntegerBy(b.negated()).plus(1);
      }
    }
  }
  $module.EuclideanModuloNumber = function(a, b) {
    let bp = Math.abs(b);
    if (0 <= a) {
      // +a: a % bp
      return a % bp;
    } else {
      // c = ((-a) % bp)
      // -a: bp - c if c > 0
      // -a: 0 if c == 0
      let c = (-a) % bp;
      return c === 0 ? c : bp - c;
    }
  }
  $module.ShiftLeft = function(b, n) {
    return b.multipliedBy(new BigNumber(2).exponentiatedBy(n));
  }
  $module.ShiftRight = function(b, n) {
    return b.dividedToIntegerBy(new BigNumber(2).exponentiatedBy(n));
  }
  $module.RotateLeft = function(b, n, w) {  // truncate(b << n) | (b >> (w - n))
    let x = _dafny.ShiftLeft(b, n).mod(new BigNumber(2).exponentiatedBy(w));
    let y = _dafny.ShiftRight(b, w - n);
    return x.plus(y);
  }
  $module.RotateRight = function(b, n, w) {  // (b >> n) | truncate(b << (w - n))
    let x = _dafny.ShiftRight(b, n);
    let y = _dafny.ShiftLeft(b, w - n).mod(new BigNumber(2).exponentiatedBy(w));;
    return x.plus(y);
  }
  $module.BitwiseAnd = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 & b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    return r;
  }
  $module.BitwiseOr = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 | b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    r = r.plus(h.multipliedBy(a | b));
    return r;
  }
  $module.BitwiseXor = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 ^ b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    r = r.plus(h.multipliedBy(a | b));
    return r;
  }
  $module.BitwiseNot = function(a, bits) {
    let r = _dafny.ZERO;
    let h = _dafny.ONE;
    for (let i = 0; i < bits; i++) {
      let bit = a.mod(2);
      if (bit.isZero()) {
        r = r.plus(h);
      }
      a = a.dividedToIntegerBy(2);
      h = h.multipliedBy(2);
    }
    return r;
  }
  $module.Quantifier = function(vals, frall, pred) {
    for (let u of vals) {
      if (pred(u) !== frall) { return !frall; }
    }
    return frall;
  }
  $module.PlusChar = function(a, b) {
    return String.fromCharCode(a.charCodeAt(0) + b.charCodeAt(0));
  }
  $module.UnicodePlusChar = function(a, b) {
    return new _dafny.CodePoint(a.value + b.value);
  }
  $module.MinusChar = function(a, b) {
    return String.fromCharCode(a.charCodeAt(0) - b.charCodeAt(0));
  }
  $module.UnicodeMinusChar = function(a, b) {
    return new _dafny.CodePoint(a.value - b.value);
  }
  $module.AllBooleans = function*() {
    yield false;
    yield true;
  }
  $module.AllChars = function*() {
    for (let i = 0; i < 0x10000; i++) {
      yield String.fromCharCode(i);
    }
  }
  $module.AllUnicodeChars = function*() {
    for (let i = 0; i < 0xD800; i++) {
      yield new _dafny.CodePoint(i);
    }
    for (let i = 0xE0000; i < 0x110000; i++) {
      yield new _dafny.CodePoint(i);
    }
  }
  $module.AllIntegers = function*() {
    yield _dafny.ZERO;
    for (let j = _dafny.ONE;; j = j.plus(1)) {
      yield j;
      yield j.negated();
    }
  }
  $module.IntegerRange = function*(lo, hi) {
    if (lo === null) {
      while (true) {
        hi = hi.minus(1);
        yield hi;
      }
    } else if (hi === null) {
      while (true) {
        yield lo;
        lo = lo.plus(1);
      }
    } else {
      while (lo.isLessThan(hi)) {
        yield lo;
        lo = lo.plus(1);
      }
    }
  }
  $module.SingleValue = function*(v) {
    yield v;
  }
  $module.HaltException = class HaltException extends Error {
    constructor(message) {
      super(message)
    }
  }
  $module.HandleHaltExceptions = function(f) {
    try {
      f()
    } catch (e) {
      if (e instanceof _dafny.HaltException) {
        process.stdout.write("[Program halted] " + e.message + "\n")
        process.exitCode = 1
      } else {
        throw e
      }
    }
  }
  $module.FromMainArguments = function(args) {
    var a = [...args];
    a.splice(0, 2, args[0] + " " + args[1]);
    return a;
  }
  $module.UnicodeFromMainArguments = function(args) {
    return $module.FromMainArguments(args).map(_dafny.Seq.UnicodeFromString);
  }
  return $module;

  // What follows are routines private to the Dafny runtime
  function buildArray(initValue, ...dims) {
    if (dims.length === 0) {
      return initValue;
    } else {
      let a = Array(dims[0].toNumber());
      let b = Array.from(a, (x) => buildArray(initValue, ...dims.slice(1)));
      return b;
    }
  }
  function arrayElementsToString(a) {
    // like `a.join(", ")`, but calling _dafny.toString(x) on every element x instead of x.toString()
    let s = "";
    let sep = "";
    for (let x of a) {
      s += sep + _dafny.toString(x);
      sep = ", ";
    }
    return s;
  }
  function BigNumberGcd(a, b){  // gcd of two non-negative BigNumber's
    while (true) {
      if (a.isZero()) {
        return b;
      } else if (b.isZero()) {
        return a;
      }
      if (a.isLessThan(b)) {
        b = b.modulo(a);
      } else {
        a = a.modulo(b);
      }
    }
  }
})();
// Dafny program systemModulePopulator.dfy compiled into JavaScript
let _System = (function() {
  let $module = {};

  $module.nat = class nat {
    constructor () {
    }
    static get Default() {
      return _dafny.ZERO;
    }
    static _Is(__source) {
      let _0_x = (__source);
      return (_dafny.ZERO).isLessThanOrEqualTo(_0_x);
    }
  };

  return $module;
})(); // end of module _System
let Opd01C3C3TerminalApplicationAuthority = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C3C3TerminalApplicationAuthority._default";
    }
    _parentTraits() {
      return [];
    }
    static ToOpt(s) {
      let _source0 = s;
      {
        if (_source0.is_Malformed) {
          return Opd01C3C3TerminalApplicationAuthority.OptScalar.create_Absent();
        }
      }
      {
        let _0_v = (_source0).v;
        return Opd01C3C3TerminalApplicationAuthority.OptScalar.create_Present(_0_v);
      }
    };
    static Project(c) {
      return Opd01C3C3TerminalApplicationAuthority.Detail.create_Detail(Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_finalUnproductiveRounds), Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_unproductiveRoundThreshold), Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_episodeCharged), Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_episodeLimit), Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_runCharged), Opd01C3C3TerminalApplicationAuthority.__default.ToOpt((c).dtor_runLimit));
    };
    static CountsComplete(c) {
      return (((((((c).dtor_finalUnproductiveRounds).is_Valid) && (((c).dtor_unproductiveRoundThreshold).is_Valid)) && (((c).dtor_episodeCharged).is_Valid)) && (((c).dtor_episodeLimit).is_Valid)) && (((c).dtor_runCharged).is_Valid)) && (((c).dtor_runLimit).is_Valid);
    };
    static CountForRun(snaps, s, r) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((snaps).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          let _1_last = (snaps)[(new BigNumber((snaps).length)).minus(_dafny.ONE)];
          _0___accumulator = (_0___accumulator).plus((((((_1_last).dtor_session).isEqualTo(s)) && (((_1_last).dtor_run).isEqualTo(r))) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = (snaps).slice(0, (new BigNumber((snaps).length)).minus(_dafny.ONE));
          let _in1 = s;
          let _in2 = r;
          snaps = _in0;
          s = _in1;
          r = _in2;
          continue TAIL_CALL_START;
        }
      }
    };
    static FindForRun(snaps, s, r) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((snaps).length)).isEqualTo(_dafny.ZERO)) {
          return Opd01C3C3TerminalApplicationAuthority.OptSnapshot.create_NoSnap();
        } else {
          let _0_last = (snaps)[(new BigNumber((snaps).length)).minus(_dafny.ONE)];
          if ((((_0_last).dtor_session).isEqualTo(s)) && (((_0_last).dtor_run).isEqualTo(r))) {
            return Opd01C3C3TerminalApplicationAuthority.OptSnapshot.create_YesSnap(_0_last);
          } else {
            let _in0 = (snaps).slice(0, (new BigNumber((snaps).length)).minus(_dafny.ONE));
            let _in1 = s;
            let _in2 = r;
            snaps = _in0;
            s = _in1;
            r = _in2;
            continue TAIL_CALL_START;
          }
        }
      }
    };
    static UniqueForRun(snaps, s, r) {
      if ((Opd01C3C3TerminalApplicationAuthority.__default.CountForRun(snaps, s, r)).isEqualTo(_dafny.ONE)) {
        return Opd01C3C3TerminalApplicationAuthority.__default.FindForRun(snaps, s, r);
      } else {
        return Opd01C3C3TerminalApplicationAuthority.OptSnapshot.create_NoSnap();
      }
    };
    static ClassifyTerminal(t) {
      if (!((t).dtor_status).isEqualTo(Opd01C3C3TerminalApplicationAuthority.__default.AbortedStatus)) {
        return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
      } else if (!_dafny.areEqual((t).dtor_outcome, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied())) {
        return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
      } else if (!((t).dtor_reason).isEqualTo(Opd01C3C3TerminalApplicationAuthority.__default.StagnationReasonToken)) {
        return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
      } else {
        return Opd01C3C3TerminalApplicationAuthority.Cause.create_StagnationExhausted();
      }
    };
    static CountLinked(requests, run, e) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((requests).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          let _1_last = (requests)[(new BigNumber((requests).length)).minus(_dafny.ONE)];
          _0___accumulator = (_0___accumulator).plus((((((_1_last).dtor_run).isEqualTo(run)) && (((_1_last).dtor_evalSeq).isEqualTo(e))) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = (requests).slice(0, (new BigNumber((requests).length)).minus(_dafny.ONE));
          let _in1 = run;
          let _in2 = e;
          requests = _in0;
          run = _in1;
          e = _in2;
          continue TAIL_CALL_START;
        }
      }
    };
    static FindLinked(requests, run, e) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((requests).length)).isEqualTo(_dafny.ZERO)) {
          return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail();
        } else {
          let _0_last = (requests)[(new BigNumber((requests).length)).minus(_dafny.ONE)];
          if ((((_0_last).dtor_run).isEqualTo(run)) && (((_0_last).dtor_evalSeq).isEqualTo(e))) {
            return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_YesDetail(Opd01C3C3TerminalApplicationAuthority.__default.Project((_0_last).dtor_counts));
          } else {
            let _in0 = (requests).slice(0, (new BigNumber((requests).length)).minus(_dafny.ONE));
            let _in1 = run;
            let _in2 = e;
            requests = _in0;
            run = _in1;
            e = _in2;
            continue TAIL_CALL_START;
          }
        }
      }
    };
    static LinkedDetail(sn) {
      let _source0 = ((sn).dtor_terminal).dtor_evalSeq;
      {
        if (_source0.is_NoEval) {
          return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail();
        }
      }
      {
        let _0_e = (_source0).e;
        if (!_dafny.areEqual(((sn).dtor_terminal).dtor_outcome, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied())) {
          return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail();
        } else if ((Opd01C3C3TerminalApplicationAuthority.__default.CountLinked((sn).dtor_requests, (sn).dtor_run, _0_e)).isEqualTo(_dafny.ONE)) {
          return Opd01C3C3TerminalApplicationAuthority.__default.FindLinked((sn).dtor_requests, (sn).dtor_run, _0_e);
        } else {
          return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail();
        }
      }
    };
    static Resolve(writer, exp, snaps) {
      if (_dafny.areEqual(writer, Opd01C3C3TerminalApplicationAuthority.Writer.create_OperatorCancel())) {
        return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.create_OperatorInterruption(), Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail(), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
      } else if (_dafny.areEqual(writer, Opd01C3C3TerminalApplicationAuthority.Writer.create_RuntimeInterruption())) {
        let _source0 = exp;
        {
          if (_source0.is_NoExpected) {
            return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail(), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
          }
        }
        {
          let _0_e = (_source0).e;
          let _source1 = Opd01C3C3TerminalApplicationAuthority.__default.UniqueForRun(snaps, (_0_e).dtor_session, (_0_e).dtor_run);
          {
            if (_source1.is_NoSnap) {
              return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail(), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
            }
          }
          {
            let _1_sn = (_source1).s;
            let _2_c = Opd01C3C3TerminalApplicationAuthority.__default.ClassifyTerminal((_1_sn).dtor_terminal);
            if (_dafny.areEqual(_2_c, Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable())) {
              return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail(), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
            } else {
              return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(_2_c, Opd01C3C3TerminalApplicationAuthority.__default.LinkedDetail(_1_sn), Opd01C3C3TerminalApplicationAuthority.OptRun.create_YesRun((_1_sn).dtor_run));
            }
          }
        }
      } else {
        return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail(), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
      }
    };
    static ExpectedOf(o) {
      return Opd01C3C3TerminalApplicationAuthority.OptExpected.create_YesExpected(Opd01C3C3TerminalApplicationAuthority.Expected.create_Expected((o).dtor_taskId, (o).dtor_runId));
    };
    static Deposit(st, applicant, writer, snaps, nextPhase) {
      if (!_dafny.areEqual(applicant, (st).dtor_owner)) {
        return st;
      } else {
        let _0_r = Opd01C3C3TerminalApplicationAuthority.__default.Resolve(writer, Opd01C3C3TerminalApplicationAuthority.__default.ExpectedOf(applicant), snaps);
        let _1_cause = ((_dafny.areEqual(nextPhase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable())) ? ((_0_r).dtor_cause) : (Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable()));
        let _2_detail = ((_dafny.areEqual(nextPhase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable())) ? ((_0_r).dtor_detail) : (Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail()));
        return Opd01C3C3TerminalApplicationAuthority.State.create_State((st).dtor_owner, nextPhase, ((st).dtor_stamp).plus(_dafny.ONE), Opd01C3C3TerminalApplicationAuthority.Publication.create_Publication(((st).dtor_stamp).plus(_dafny.ONE), nextPhase, (st).dtor_owner, _1_cause, _2_detail), (st).dtor_deferred);
      }
    };
    static Advance(st, nextOwner, writer, snaps, nextPhase, nextDeferred) {
      let _0_r = Opd01C3C3TerminalApplicationAuthority.__default.Resolve(writer, Opd01C3C3TerminalApplicationAuthority.__default.ExpectedOf(nextOwner), snaps);
      let _1_cause = ((_dafny.areEqual(nextPhase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable())) ? ((_0_r).dtor_cause) : (Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable()));
      let _2_detail = ((_dafny.areEqual(nextPhase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable())) ? ((_0_r).dtor_detail) : (Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail()));
      return Opd01C3C3TerminalApplicationAuthority.State.create_State(nextOwner, nextPhase, ((st).dtor_stamp).plus(_dafny.ONE), Opd01C3C3TerminalApplicationAuthority.Publication.create_Publication(((st).dtor_stamp).plus(_dafny.ONE), nextPhase, nextOwner, _1_cause, _2_detail), nextDeferred);
    };
    static ReleaseDeferred(st, applicant, markerRun, writer, snaps) {
      if (!_dafny.areEqual(applicant, (st).dtor_owner)) {
        return st;
      } else if (!_dafny.areEqual((st).dtor_deferred, Opd01C3C3TerminalApplicationAuthority.OptRun.create_YesRun(markerRun))) {
        return st;
      } else {
        let _0_r = Opd01C3C3TerminalApplicationAuthority.__default.Resolve(writer, Opd01C3C3TerminalApplicationAuthority.OptExpected.create_YesExpected(Opd01C3C3TerminalApplicationAuthority.Expected.create_Expected((applicant).dtor_taskId, markerRun)), snaps);
        return Opd01C3C3TerminalApplicationAuthority.State.create_State((st).dtor_owner, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable(), ((st).dtor_stamp).plus(_dafny.ONE), Opd01C3C3TerminalApplicationAuthority.Publication.create_Publication(((st).dtor_stamp).plus(_dafny.ONE), Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable(), (st).dtor_owner, (_0_r).dtor_cause, (_0_r).dtor_detail), Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun());
      }
    };
    static SelectedCause(phase, stateSeq, stateTaskId, stateEpoch, reason) {
      if (!_dafny.areEqual(phase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable())) {
        return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
      } else {
        let _source0 = reason;
        {
          if (_source0.is_NoReason) {
            return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
          }
        }
        {
          let _0_r = (_source0).r;
          if (((((_0_r).dtor_stamp).isEqualTo(stateSeq)) && (((_0_r).dtor_taskId).isEqualTo(stateTaskId))) && (((_0_r).dtor_epoch).isEqualTo(stateEpoch))) {
            return (_0_r).dtor_cause;
          } else {
            return Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable();
          }
        }
      }
    };
    static LabelOf(c) {
      let _source0 = c;
      {
        if (_source0.is_OperatorInterruption) {
          return _dafny.ONE;
        }
      }
      {
        if (_source0.is_StagnationExhausted) {
          return new BigNumber(2);
        }
      }
      {
        return new BigNumber(3);
      }
    };
    static TaskHeaderLabel(phase, stateSeq, stateTaskId, stateEpoch, reason) {
      return Opd01C3C3TerminalApplicationAuthority.__default.LabelOf(Opd01C3C3TerminalApplicationAuthority.__default.SelectedCause(phase, stateSeq, stateTaskId, stateEpoch, reason));
    };
    static ResumePanelLabel(phase, stateSeq, stateTaskId, stateEpoch, reason) {
      return Opd01C3C3TerminalApplicationAuthority.__default.LabelOf(Opd01C3C3TerminalApplicationAuthority.__default.SelectedCause(phase, stateSeq, stateTaskId, stateEpoch, reason));
    };
    static IsPausedLabeled(phase) {
      return _dafny.areEqual(phase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable());
    };
    static LifecycleNext(phase, resumeRequested) {
      if ((resumeRequested) && (_dafny.areEqual(phase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable()))) {
        return Opd01C3C3TerminalApplicationAuthority.Phase.create_Streaming();
      } else {
        return phase;
      }
    };
    static ResumeEligibleOf(phase) {
      return _dafny.areEqual(phase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable());
    };
    static ResumeDispatch(phase, resumeRequested) {
      return (resumeRequested) && (_dafny.areEqual(phase, Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable()));
    };
    static Step(writer, exp, snaps, phase, resumeRequested) {
      let _0_r = Opd01C3C3TerminalApplicationAuthority.__default.Resolve(writer, exp, snaps);
      return Opd01C3C3TerminalApplicationAuthority.ExecOutcome.create_ExecOutcome(Opd01C3C3TerminalApplicationAuthority.__default.LifecycleNext(phase, resumeRequested), Opd01C3C3TerminalApplicationAuthority.__default.ResumeEligibleOf(phase), Opd01C3C3TerminalApplicationAuthority.__default.ResumeDispatch(phase, resumeRequested), (_0_r).dtor_cause, (_0_r).dtor_detail);
    };
    static get StagnationCounts() {
      return Opd01C3C3TerminalApplicationAuthority.Counts.create_Counts(Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(5)), Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(5)), Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(2)), Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(2)), Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(3)), Opd01C3C3TerminalApplicationAuthority.Scalar.create_Valid(new BigNumber(4)));
    };
    static get AbortedStatus() {
      return _dafny.ONE;
    };
    static get StagnationReasonToken() {
      return new BigNumber(4);
    };
  };

  $module.Cause = class Cause {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_OperatorInterruption() {
      let $dt = new Cause(0);
      return $dt;
    }
    static create_StagnationExhausted() {
      let $dt = new Cause(1);
      return $dt;
    }
    static create_Unavailable() {
      let $dt = new Cause(2);
      return $dt;
    }
    get is_OperatorInterruption() { return this.$tag === 0; }
    get is_StagnationExhausted() { return this.$tag === 1; }
    get is_Unavailable() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Cause.create_OperatorInterruption();
      yield Cause.create_StagnationExhausted();
      yield Cause.create_Unavailable();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Cause.OperatorInterruption";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.Cause.StagnationExhausted";
      } else if (this.$tag === 2) {
        return "Opd01C3C3TerminalApplicationAuthority.Cause.Unavailable";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Cause.create_OperatorInterruption();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Cause.Default();
        }
      };
    }
  }

  $module.Writer = class Writer {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_OperatorCancel() {
      let $dt = new Writer(0);
      return $dt;
    }
    static create_RuntimeInterruption() {
      let $dt = new Writer(1);
      return $dt;
    }
    static create_OtherWriter() {
      let $dt = new Writer(2);
      return $dt;
    }
    get is_OperatorCancel() { return this.$tag === 0; }
    get is_RuntimeInterruption() { return this.$tag === 1; }
    get is_OtherWriter() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Writer.create_OperatorCancel();
      yield Writer.create_RuntimeInterruption();
      yield Writer.create_OtherWriter();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Writer.OperatorCancel";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.Writer.RuntimeInterruption";
      } else if (this.$tag === 2) {
        return "Opd01C3C3TerminalApplicationAuthority.Writer.OtherWriter";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Writer.create_OperatorCancel();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Writer.Default();
        }
      };
    }
  }

  $module.TerminalOutcome = class TerminalOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Requested() {
      let $dt = new TerminalOutcome(0);
      return $dt;
    }
    static create_Applied() {
      let $dt = new TerminalOutcome(1);
      return $dt;
    }
    static create_NotApplied() {
      let $dt = new TerminalOutcome(2);
      return $dt;
    }
    get is_Requested() { return this.$tag === 0; }
    get is_Applied() { return this.$tag === 1; }
    get is_NotApplied() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield TerminalOutcome.create_Requested();
      yield TerminalOutcome.create_Applied();
      yield TerminalOutcome.create_NotApplied();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.Requested";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.Applied";
      } else if (this.$tag === 2) {
        return "Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.NotApplied";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Requested();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TerminalOutcome.Default();
        }
      };
    }
  }

  $module.OptEval = class OptEval {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoEval() {
      let $dt = new OptEval(0);
      return $dt;
    }
    static create_YesEval(e) {
      let $dt = new OptEval(1);
      $dt.e = e;
      return $dt;
    }
    get is_NoEval() { return this.$tag === 0; }
    get is_YesEval() { return this.$tag === 1; }
    get dtor_e() { return this.e; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptEval.NoEval";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptEval.YesEval" + "(" + _dafny.toString(this.e) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.e, other.e);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptEval.create_NoEval();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptEval.Default();
        }
      };
    }
  }

  $module.OptRun = class OptRun {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoRun() {
      let $dt = new OptRun(0);
      return $dt;
    }
    static create_YesRun(r) {
      let $dt = new OptRun(1);
      $dt.r = r;
      return $dt;
    }
    get is_NoRun() { return this.$tag === 0; }
    get is_YesRun() { return this.$tag === 1; }
    get dtor_r() { return this.r; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptRun.NoRun";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptRun.YesRun" + "(" + _dafny.toString(this.r) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.r, other.r);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptRun.create_NoRun();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptRun.Default();
        }
      };
    }
  }

  $module.Phase = class Phase {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Streaming() {
      let $dt = new Phase(0);
      return $dt;
    }
    static create_Resumable() {
      let $dt = new Phase(1);
      return $dt;
    }
    static create_Completed() {
      let $dt = new Phase(2);
      return $dt;
    }
    get is_Streaming() { return this.$tag === 0; }
    get is_Resumable() { return this.$tag === 1; }
    get is_Completed() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Phase.create_Streaming();
      yield Phase.create_Resumable();
      yield Phase.create_Completed();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Phase.Streaming";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.Phase.Resumable";
      } else if (this.$tag === 2) {
        return "Opd01C3C3TerminalApplicationAuthority.Phase.Completed";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Phase.create_Streaming();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Phase.Default();
        }
      };
    }
  }

  $module.Scalar = class Scalar {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Malformed() {
      let $dt = new Scalar(0);
      return $dt;
    }
    static create_Valid(v) {
      let $dt = new Scalar(1);
      $dt.v = v;
      return $dt;
    }
    get is_Malformed() { return this.$tag === 0; }
    get is_Valid() { return this.$tag === 1; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Scalar.Malformed";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.Scalar.Valid" + "(" + _dafny.toString(this.v) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.v, other.v);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Scalar.create_Malformed();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Scalar.Default();
        }
      };
    }
  }

  $module.OptScalar = class OptScalar {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Absent() {
      let $dt = new OptScalar(0);
      return $dt;
    }
    static create_Present(v) {
      let $dt = new OptScalar(1);
      $dt.v = v;
      return $dt;
    }
    get is_Absent() { return this.$tag === 0; }
    get is_Present() { return this.$tag === 1; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptScalar.Absent";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptScalar.Present" + "(" + _dafny.toString(this.v) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.v, other.v);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptScalar.create_Absent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptScalar.Default();
        }
      };
    }
  }

  $module.Detail = class Detail {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Detail(finalUnproductiveRounds, unproductiveRoundThreshold, episodeCharged, episodeLimit, runCharged, runLimit) {
      let $dt = new Detail(0);
      $dt.finalUnproductiveRounds = finalUnproductiveRounds;
      $dt.unproductiveRoundThreshold = unproductiveRoundThreshold;
      $dt.episodeCharged = episodeCharged;
      $dt.episodeLimit = episodeLimit;
      $dt.runCharged = runCharged;
      $dt.runLimit = runLimit;
      return $dt;
    }
    get is_Detail() { return this.$tag === 0; }
    get dtor_finalUnproductiveRounds() { return this.finalUnproductiveRounds; }
    get dtor_unproductiveRoundThreshold() { return this.unproductiveRoundThreshold; }
    get dtor_episodeCharged() { return this.episodeCharged; }
    get dtor_episodeLimit() { return this.episodeLimit; }
    get dtor_runCharged() { return this.runCharged; }
    get dtor_runLimit() { return this.runLimit; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Detail.Detail" + "(" + _dafny.toString(this.finalUnproductiveRounds) + ", " + _dafny.toString(this.unproductiveRoundThreshold) + ", " + _dafny.toString(this.episodeCharged) + ", " + _dafny.toString(this.episodeLimit) + ", " + _dafny.toString(this.runCharged) + ", " + _dafny.toString(this.runLimit) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.finalUnproductiveRounds, other.finalUnproductiveRounds) && _dafny.areEqual(this.unproductiveRoundThreshold, other.unproductiveRoundThreshold) && _dafny.areEqual(this.episodeCharged, other.episodeCharged) && _dafny.areEqual(this.episodeLimit, other.episodeLimit) && _dafny.areEqual(this.runCharged, other.runCharged) && _dafny.areEqual(this.runLimit, other.runLimit);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Detail.create_Detail(Opd01C3C3TerminalApplicationAuthority.OptScalar.Default(), Opd01C3C3TerminalApplicationAuthority.OptScalar.Default(), Opd01C3C3TerminalApplicationAuthority.OptScalar.Default(), Opd01C3C3TerminalApplicationAuthority.OptScalar.Default(), Opd01C3C3TerminalApplicationAuthority.OptScalar.Default(), Opd01C3C3TerminalApplicationAuthority.OptScalar.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Detail.Default();
        }
      };
    }
  }

  $module.OptDetail = class OptDetail {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoDetail() {
      let $dt = new OptDetail(0);
      return $dt;
    }
    static create_YesDetail(d) {
      let $dt = new OptDetail(1);
      $dt.d = d;
      return $dt;
    }
    get is_NoDetail() { return this.$tag === 0; }
    get is_YesDetail() { return this.$tag === 1; }
    get dtor_d() { return this.d; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptDetail.NoDetail";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptDetail.YesDetail" + "(" + _dafny.toString(this.d) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.d, other.d);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptDetail.create_NoDetail();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptDetail.Default();
        }
      };
    }
  }

  $module.Counts = class Counts {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Counts(finalUnproductiveRounds, unproductiveRoundThreshold, episodeCharged, episodeLimit, runCharged, runLimit) {
      let $dt = new Counts(0);
      $dt.finalUnproductiveRounds = finalUnproductiveRounds;
      $dt.unproductiveRoundThreshold = unproductiveRoundThreshold;
      $dt.episodeCharged = episodeCharged;
      $dt.episodeLimit = episodeLimit;
      $dt.runCharged = runCharged;
      $dt.runLimit = runLimit;
      return $dt;
    }
    get is_Counts() { return this.$tag === 0; }
    get dtor_finalUnproductiveRounds() { return this.finalUnproductiveRounds; }
    get dtor_unproductiveRoundThreshold() { return this.unproductiveRoundThreshold; }
    get dtor_episodeCharged() { return this.episodeCharged; }
    get dtor_episodeLimit() { return this.episodeLimit; }
    get dtor_runCharged() { return this.runCharged; }
    get dtor_runLimit() { return this.runLimit; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Counts.Counts" + "(" + _dafny.toString(this.finalUnproductiveRounds) + ", " + _dafny.toString(this.unproductiveRoundThreshold) + ", " + _dafny.toString(this.episodeCharged) + ", " + _dafny.toString(this.episodeLimit) + ", " + _dafny.toString(this.runCharged) + ", " + _dafny.toString(this.runLimit) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.finalUnproductiveRounds, other.finalUnproductiveRounds) && _dafny.areEqual(this.unproductiveRoundThreshold, other.unproductiveRoundThreshold) && _dafny.areEqual(this.episodeCharged, other.episodeCharged) && _dafny.areEqual(this.episodeLimit, other.episodeLimit) && _dafny.areEqual(this.runCharged, other.runCharged) && _dafny.areEqual(this.runLimit, other.runLimit);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Counts.create_Counts(Opd01C3C3TerminalApplicationAuthority.Scalar.Default(), Opd01C3C3TerminalApplicationAuthority.Scalar.Default(), Opd01C3C3TerminalApplicationAuthority.Scalar.Default(), Opd01C3C3TerminalApplicationAuthority.Scalar.Default(), Opd01C3C3TerminalApplicationAuthority.Scalar.Default(), Opd01C3C3TerminalApplicationAuthority.Scalar.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Counts.Default();
        }
      };
    }
  }

  $module.Request = class Request {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Request(run, evalSeq, counts) {
      let $dt = new Request(0);
      $dt.run = run;
      $dt.evalSeq = evalSeq;
      $dt.counts = counts;
      return $dt;
    }
    get is_Request() { return this.$tag === 0; }
    get dtor_run() { return this.run; }
    get dtor_evalSeq() { return this.evalSeq; }
    get dtor_counts() { return this.counts; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Request.Request" + "(" + _dafny.toString(this.run) + ", " + _dafny.toString(this.evalSeq) + ", " + _dafny.toString(this.counts) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.run, other.run) && _dafny.areEqual(this.evalSeq, other.evalSeq) && _dafny.areEqual(this.counts, other.counts);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Request.create_Request(_dafny.ZERO, _dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.Counts.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Request.Default();
        }
      };
    }
  }

  $module.Terminal = class Terminal {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Terminal(status, outcome, reason, evalSeq) {
      let $dt = new Terminal(0);
      $dt.status = status;
      $dt.outcome = outcome;
      $dt.reason = reason;
      $dt.evalSeq = evalSeq;
      return $dt;
    }
    get is_Terminal() { return this.$tag === 0; }
    get dtor_status() { return this.status; }
    get dtor_outcome() { return this.outcome; }
    get dtor_reason() { return this.reason; }
    get dtor_evalSeq() { return this.evalSeq; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Terminal.Terminal" + "(" + _dafny.toString(this.status) + ", " + _dafny.toString(this.outcome) + ", " + _dafny.toString(this.reason) + ", " + _dafny.toString(this.evalSeq) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.status, other.status) && _dafny.areEqual(this.outcome, other.outcome) && _dafny.areEqual(this.reason, other.reason) && _dafny.areEqual(this.evalSeq, other.evalSeq);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Terminal.create_Terminal(_dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.Default(), _dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.OptEval.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Terminal.Default();
        }
      };
    }
  }

  $module.Snapshot = class Snapshot {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Snapshot(session, run, terminal, requests) {
      let $dt = new Snapshot(0);
      $dt.session = session;
      $dt.run = run;
      $dt.terminal = terminal;
      $dt.requests = requests;
      return $dt;
    }
    get is_Snapshot() { return this.$tag === 0; }
    get dtor_session() { return this.session; }
    get dtor_run() { return this.run; }
    get dtor_terminal() { return this.terminal; }
    get dtor_requests() { return this.requests; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Snapshot.Snapshot" + "(" + _dafny.toString(this.session) + ", " + _dafny.toString(this.run) + ", " + _dafny.toString(this.terminal) + ", " + _dafny.toString(this.requests) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.session, other.session) && _dafny.areEqual(this.run, other.run) && _dafny.areEqual(this.terminal, other.terminal) && _dafny.areEqual(this.requests, other.requests);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Snapshot.create_Snapshot(_dafny.ZERO, _dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.Terminal.Default(), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Snapshot.Default();
        }
      };
    }
  }

  $module.OptSnapshot = class OptSnapshot {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoSnap() {
      let $dt = new OptSnapshot(0);
      return $dt;
    }
    static create_YesSnap(s) {
      let $dt = new OptSnapshot(1);
      $dt.s = s;
      return $dt;
    }
    get is_NoSnap() { return this.$tag === 0; }
    get is_YesSnap() { return this.$tag === 1; }
    get dtor_s() { return this.s; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptSnapshot.NoSnap";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptSnapshot.YesSnap" + "(" + _dafny.toString(this.s) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.s, other.s);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptSnapshot.create_NoSnap();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptSnapshot.Default();
        }
      };
    }
  }

  $module.Expected = class Expected {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Expected(session, run) {
      let $dt = new Expected(0);
      $dt.session = session;
      $dt.run = run;
      return $dt;
    }
    get is_Expected() { return this.$tag === 0; }
    get dtor_session() { return this.session; }
    get dtor_run() { return this.run; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Expected.Expected" + "(" + _dafny.toString(this.session) + ", " + _dafny.toString(this.run) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.session, other.session) && _dafny.areEqual(this.run, other.run);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Expected.create_Expected(_dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Expected.Default();
        }
      };
    }
  }

  $module.OptExpected = class OptExpected {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoExpected() {
      let $dt = new OptExpected(0);
      return $dt;
    }
    static create_YesExpected(e) {
      let $dt = new OptExpected(1);
      $dt.e = e;
      return $dt;
    }
    get is_NoExpected() { return this.$tag === 0; }
    get is_YesExpected() { return this.$tag === 1; }
    get dtor_e() { return this.e; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptExpected.NoExpected";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptExpected.YesExpected" + "(" + _dafny.toString(this.e) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.e, other.e);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptExpected.create_NoExpected();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptExpected.Default();
        }
      };
    }
  }

  $module.Resolution = class Resolution {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Resolution(cause, detail, sourceOccurrence) {
      let $dt = new Resolution(0);
      $dt.cause = cause;
      $dt.detail = detail;
      $dt.sourceOccurrence = sourceOccurrence;
      return $dt;
    }
    get is_Resolution() { return this.$tag === 0; }
    get dtor_cause() { return this.cause; }
    get dtor_detail() { return this.detail; }
    get dtor_sourceOccurrence() { return this.sourceOccurrence; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Resolution.Resolution" + "(" + _dafny.toString(this.cause) + ", " + _dafny.toString(this.detail) + ", " + _dafny.toString(this.sourceOccurrence) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.cause, other.cause) && _dafny.areEqual(this.detail, other.detail) && _dafny.areEqual(this.sourceOccurrence, other.sourceOccurrence);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Resolution.create_Resolution(Opd01C3C3TerminalApplicationAuthority.Cause.Default(), Opd01C3C3TerminalApplicationAuthority.OptDetail.Default(), Opd01C3C3TerminalApplicationAuthority.OptRun.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Resolution.Default();
        }
      };
    }
  }

  $module.Owner = class Owner {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Owner(taskId, epoch, runId) {
      let $dt = new Owner(0);
      $dt.taskId = taskId;
      $dt.epoch = epoch;
      $dt.runId = runId;
      return $dt;
    }
    get is_Owner() { return this.$tag === 0; }
    get dtor_taskId() { return this.taskId; }
    get dtor_epoch() { return this.epoch; }
    get dtor_runId() { return this.runId; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Owner.Owner" + "(" + _dafny.toString(this.taskId) + ", " + _dafny.toString(this.epoch) + ", " + _dafny.toString(this.runId) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.taskId, other.taskId) && _dafny.areEqual(this.epoch, other.epoch) && _dafny.areEqual(this.runId, other.runId);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Owner.create_Owner(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Owner.Default();
        }
      };
    }
  }

  $module.Publication = class Publication {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Publication(stamp, phase, owner, cause, detail) {
      let $dt = new Publication(0);
      $dt.stamp = stamp;
      $dt.phase = phase;
      $dt.owner = owner;
      $dt.cause = cause;
      $dt.detail = detail;
      return $dt;
    }
    get is_Publication() { return this.$tag === 0; }
    get dtor_stamp() { return this.stamp; }
    get dtor_phase() { return this.phase; }
    get dtor_owner() { return this.owner; }
    get dtor_cause() { return this.cause; }
    get dtor_detail() { return this.detail; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.Publication.Publication" + "(" + _dafny.toString(this.stamp) + ", " + _dafny.toString(this.phase) + ", " + _dafny.toString(this.owner) + ", " + _dafny.toString(this.cause) + ", " + _dafny.toString(this.detail) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.stamp, other.stamp) && _dafny.areEqual(this.phase, other.phase) && _dafny.areEqual(this.owner, other.owner) && _dafny.areEqual(this.cause, other.cause) && _dafny.areEqual(this.detail, other.detail);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.Publication.create_Publication(_dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.Phase.Default(), Opd01C3C3TerminalApplicationAuthority.Owner.Default(), Opd01C3C3TerminalApplicationAuthority.Cause.Default(), Opd01C3C3TerminalApplicationAuthority.OptDetail.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Publication.Default();
        }
      };
    }
  }

  $module.State = class State {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_State(owner, phase, stamp, publication, deferred) {
      let $dt = new State(0);
      $dt.owner = owner;
      $dt.phase = phase;
      $dt.stamp = stamp;
      $dt.publication = publication;
      $dt.deferred = deferred;
      return $dt;
    }
    get is_State() { return this.$tag === 0; }
    get dtor_owner() { return this.owner; }
    get dtor_phase() { return this.phase; }
    get dtor_stamp() { return this.stamp; }
    get dtor_publication() { return this.publication; }
    get dtor_deferred() { return this.deferred; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.State.State" + "(" + _dafny.toString(this.owner) + ", " + _dafny.toString(this.phase) + ", " + _dafny.toString(this.stamp) + ", " + _dafny.toString(this.publication) + ", " + _dafny.toString(this.deferred) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.owner, other.owner) && _dafny.areEqual(this.phase, other.phase) && _dafny.areEqual(this.stamp, other.stamp) && _dafny.areEqual(this.publication, other.publication) && _dafny.areEqual(this.deferred, other.deferred);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.State.create_State(Opd01C3C3TerminalApplicationAuthority.Owner.Default(), Opd01C3C3TerminalApplicationAuthority.Phase.Default(), _dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.Publication.Default(), Opd01C3C3TerminalApplicationAuthority.OptRun.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return State.Default();
        }
      };
    }
  }

  $module.ReasonProj = class ReasonProj {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ReasonProj(cause, stamp, taskId, epoch) {
      let $dt = new ReasonProj(0);
      $dt.cause = cause;
      $dt.stamp = stamp;
      $dt.taskId = taskId;
      $dt.epoch = epoch;
      return $dt;
    }
    get is_ReasonProj() { return this.$tag === 0; }
    get dtor_cause() { return this.cause; }
    get dtor_stamp() { return this.stamp; }
    get dtor_taskId() { return this.taskId; }
    get dtor_epoch() { return this.epoch; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.ReasonProj.ReasonProj" + "(" + _dafny.toString(this.cause) + ", " + _dafny.toString(this.stamp) + ", " + _dafny.toString(this.taskId) + ", " + _dafny.toString(this.epoch) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.cause, other.cause) && _dafny.areEqual(this.stamp, other.stamp) && _dafny.areEqual(this.taskId, other.taskId) && _dafny.areEqual(this.epoch, other.epoch);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.ReasonProj.create_ReasonProj(Opd01C3C3TerminalApplicationAuthority.Cause.Default(), _dafny.ZERO, _dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return ReasonProj.Default();
        }
      };
    }
  }

  $module.OptReasonProj = class OptReasonProj {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoReason() {
      let $dt = new OptReasonProj(0);
      return $dt;
    }
    static create_YesReason(r) {
      let $dt = new OptReasonProj(1);
      $dt.r = r;
      return $dt;
    }
    get is_NoReason() { return this.$tag === 0; }
    get is_YesReason() { return this.$tag === 1; }
    get dtor_r() { return this.r; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.OptReasonProj.NoReason";
      } else if (this.$tag === 1) {
        return "Opd01C3C3TerminalApplicationAuthority.OptReasonProj.YesReason" + "(" + _dafny.toString(this.r) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.r, other.r);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.OptReasonProj.create_NoReason();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptReasonProj.Default();
        }
      };
    }
  }

  $module.ExecOutcome = class ExecOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ExecOutcome(nextPhase, resumeEligible, resumeDispatched, cause, detail) {
      let $dt = new ExecOutcome(0);
      $dt.nextPhase = nextPhase;
      $dt.resumeEligible = resumeEligible;
      $dt.resumeDispatched = resumeDispatched;
      $dt.cause = cause;
      $dt.detail = detail;
      return $dt;
    }
    get is_ExecOutcome() { return this.$tag === 0; }
    get dtor_nextPhase() { return this.nextPhase; }
    get dtor_resumeEligible() { return this.resumeEligible; }
    get dtor_resumeDispatched() { return this.resumeDispatched; }
    get dtor_cause() { return this.cause; }
    get dtor_detail() { return this.detail; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C3TerminalApplicationAuthority.ExecOutcome.ExecOutcome" + "(" + _dafny.toString(this.nextPhase) + ", " + _dafny.toString(this.resumeEligible) + ", " + _dafny.toString(this.resumeDispatched) + ", " + _dafny.toString(this.cause) + ", " + _dafny.toString(this.detail) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.nextPhase, other.nextPhase) && this.resumeEligible === other.resumeEligible && this.resumeDispatched === other.resumeDispatched && _dafny.areEqual(this.cause, other.cause) && _dafny.areEqual(this.detail, other.detail);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C3TerminalApplicationAuthority.ExecOutcome.create_ExecOutcome(Opd01C3C3TerminalApplicationAuthority.Phase.Default(), false, false, Opd01C3C3TerminalApplicationAuthority.Cause.Default(), Opd01C3C3TerminalApplicationAuthority.OptDetail.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return ExecOutcome.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Opd01C3C3TerminalApplicationAuthority
let Opd01C3C8TerminalAdmissionAtomicity = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C3C8TerminalAdmissionAtomicity._default";
    }
    _parentTraits() {
      return [];
    }
    static Admits(st, arriving) {
      if (_dafny.areEqual((st).dtor_phase, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Idle())) {
        return true;
      } else if (((st).dtor_owner).is_YesRun) {
        return ((arriving).is_YesRun) && (((arriving).dtor_r).isEqualTo(((st).dtor_owner).dtor_r));
      } else if ((st).dtor_pendingStart) {
        return false;
      } else {
        return true;
      }
    };
    static SelectedCause(st) {
      return Opd01C3C3TerminalApplicationAuthority.__default.SelectedCause(((_dafny.areEqual((st).dtor_phase, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable())) ? (Opd01C3C3TerminalApplicationAuthority.Phase.create_Resumable()) : (Opd01C3C3TerminalApplicationAuthority.Phase.create_Streaming())), (st).dtor_stamp, _dafny.ZERO, _dafny.ZERO, Opd01C3C3TerminalApplicationAuthority.OptReasonProj.create_YesReason(Opd01C3C3TerminalApplicationAuthority.ReasonProj.create_ReasonProj((st).dtor_cause, (st).dtor_stamp, _dafny.ZERO, _dafny.ZERO)));
    };
    static ApplyTerminal(st, arriving, interrupted, cause, committedPhase) {
      if (!(Opd01C3C8TerminalAdmissionAtomicity.__default.Admits(st, arriving))) {
        return st;
      } else {
        let _0_t = Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(interrupted, (((interrupted) && ((arriving).is_YesRun)) ? (arriving) : (Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun())));
        return Opd01C3C8TerminalAdmissionAtomicity.State.create_State((st).dtor_owner, (st).dtor_pendingStart, (st).dtor_generation, (st).dtor_displaced, _0_t, committedPhase, ((st).dtor_stamp).plus(_dafny.ONE), false, (st).dtor_marker, cause, (((arriving).is_YesRun) ? (_dafny.Seq.Concat((st).dtor_history, _dafny.Seq.of((arriving).dtor_r))) : ((st).dtor_history)));
      }
    };
    static Deposit(st, arriving, interrupted) {
      if (!(Opd01C3C8TerminalAdmissionAtomicity.__default.Admits(st, arriving))) {
        return st;
      } else {
        return Opd01C3C8TerminalAdmissionAtomicity.State.create_State((st).dtor_owner, (st).dtor_pendingStart, (st).dtor_generation, (st).dtor_displaced, (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_YesMarker(Opd01C3C8TerminalAdmissionAtomicity.Marker.create_Marker(_dafny.ZERO, (((interrupted) && ((arriving).is_YesRun)) ? (arriving) : (Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun())), (st).dtor_generation, interrupted)), (st).dtor_cause, (((arriving).is_YesRun) ? (_dafny.Seq.Concat((st).dtor_history, _dafny.Seq.of((arriving).dtor_r))) : ((st).dtor_history)));
      }
    };
    static Supersede(st) {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), true, ((st).dtor_generation).plus(_dafny.ONE), ((((st).dtor_owner).is_YesRun) ? ((st).dtor_owner) : ((st).dtor_displaced)), (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, (st).dtor_marker, (st).dtor_cause, (st).dtor_history);
    };
    static Release(st, committedPhase, cause) {
      if (((st).dtor_marker).is_NoMarker) {
        return st;
      } else if (!((((st).dtor_marker).dtor_m).dtor_generation).isEqualTo((st).dtor_generation)) {
        return Opd01C3C8TerminalAdmissionAtomicity.State.create_State((st).dtor_owner, (st).dtor_pendingStart, (st).dtor_generation, (st).dtor_displaced, (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), (st).dtor_cause, (st).dtor_history);
      } else {
        return Opd01C3C8TerminalAdmissionAtomicity.State.create_State((st).dtor_owner, (st).dtor_pendingStart, (st).dtor_generation, (st).dtor_displaced, (st).dtor_translator, committedPhase, ((st).dtor_stamp).plus(_dafny.ONE), (st).dtor_running, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), cause, (st).dtor_history);
      }
    };
    static BindStart(st, r) {
      if (((st).dtor_owner).is_YesRun) {
        if ((r).isEqualTo(((st).dtor_owner).dtor_r)) {
          return Opd01C3C8TerminalAdmissionAtomicity.State.create_State((st).dtor_owner, false, (st).dtor_generation, (st).dtor_displaced, (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, (st).dtor_marker, (st).dtor_cause, (st).dtor_history);
        } else {
          return st;
        }
      } else if ((st).dtor_pendingStart) {
        if ((((st).dtor_displaced).is_YesRun) && ((r).isEqualTo(((st).dtor_displaced).dtor_r))) {
          return st;
        } else {
          return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(r), false, ((st).dtor_generation).plus(_dafny.ONE), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, (st).dtor_marker, (st).dtor_cause, (st).dtor_history);
        }
      } else {
        return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(r), false, ((st).dtor_generation).plus(_dafny.ONE), (st).dtor_displaced, (st).dtor_translator, (st).dtor_phase, (st).dtor_stamp, (st).dtor_running, (st).dtor_marker, (st).dtor_cause, (st).dtor_history);
      }
    };
    static TransportAdmits(st, occ) {
      if ((((st).dtor_owner).is_YesRun) && (((occ).dtor_runId).isEqualTo(((st).dtor_owner).dtor_r))) {
        return true;
      } else {
        return ((occ).dtor_bornGen).isEqualTo((st).dtor_generation);
      }
    };
  };

  $module.OptRun = class OptRun {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoRun() {
      let $dt = new OptRun(0);
      return $dt;
    }
    static create_YesRun(r) {
      let $dt = new OptRun(1);
      $dt.r = r;
      return $dt;
    }
    get is_NoRun() { return this.$tag === 0; }
    get is_YesRun() { return this.$tag === 1; }
    get dtor_r() { return this.r; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.OptRun.NoRun";
      } else if (this.$tag === 1) {
        return "Opd01C3C8TerminalAdmissionAtomicity.OptRun.YesRun" + "(" + _dafny.toString(this.r) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.r, other.r);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptRun.Default();
        }
      };
    }
  }

  $module.Phase = class Phase {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Streaming() {
      let $dt = new Phase(0);
      return $dt;
    }
    static create_Resumable() {
      let $dt = new Phase(1);
      return $dt;
    }
    static create_Completed() {
      let $dt = new Phase(2);
      return $dt;
    }
    static create_Idle() {
      let $dt = new Phase(3);
      return $dt;
    }
    get is_Streaming() { return this.$tag === 0; }
    get is_Resumable() { return this.$tag === 1; }
    get is_Completed() { return this.$tag === 2; }
    get is_Idle() { return this.$tag === 3; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Phase.create_Streaming();
      yield Phase.create_Resumable();
      yield Phase.create_Completed();
      yield Phase.create_Idle();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Phase.Streaming";
      } else if (this.$tag === 1) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Phase.Resumable";
      } else if (this.$tag === 2) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Phase.Completed";
      } else if (this.$tag === 3) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Phase.Idle";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Phase.Default();
        }
      };
    }
  }

  $module.Translator = class Translator {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Translator(interrupted, occurrence) {
      let $dt = new Translator(0);
      $dt.interrupted = interrupted;
      $dt.occurrence = occurrence;
      return $dt;
    }
    get is_Translator() { return this.$tag === 0; }
    get dtor_interrupted() { return this.interrupted; }
    get dtor_occurrence() { return this.occurrence; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Translator.Translator" + "(" + _dafny.toString(this.interrupted) + ", " + _dafny.toString(this.occurrence) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.interrupted === other.interrupted && _dafny.areEqual(this.occurrence, other.occurrence);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(false, Opd01C3C8TerminalAdmissionAtomicity.OptRun.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Translator.Default();
        }
      };
    }
  }

  $module.Marker = class Marker {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Marker(session, occurrence, generation, interrupted) {
      let $dt = new Marker(0);
      $dt.session = session;
      $dt.occurrence = occurrence;
      $dt.generation = generation;
      $dt.interrupted = interrupted;
      return $dt;
    }
    get is_Marker() { return this.$tag === 0; }
    get dtor_session() { return this.session; }
    get dtor_occurrence() { return this.occurrence; }
    get dtor_generation() { return this.generation; }
    get dtor_interrupted() { return this.interrupted; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Marker.Marker" + "(" + _dafny.toString(this.session) + ", " + _dafny.toString(this.occurrence) + ", " + _dafny.toString(this.generation) + ", " + _dafny.toString(this.interrupted) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.session, other.session) && _dafny.areEqual(this.occurrence, other.occurrence) && _dafny.areEqual(this.generation, other.generation) && this.interrupted === other.interrupted;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.Marker.create_Marker(_dafny.ZERO, Opd01C3C8TerminalAdmissionAtomicity.OptRun.Default(), _dafny.ZERO, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Marker.Default();
        }
      };
    }
  }

  $module.OptMarker = class OptMarker {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoMarker() {
      let $dt = new OptMarker(0);
      return $dt;
    }
    static create_YesMarker(m) {
      let $dt = new OptMarker(1);
      $dt.m = m;
      return $dt;
    }
    get is_NoMarker() { return this.$tag === 0; }
    get is_YesMarker() { return this.$tag === 1; }
    get dtor_m() { return this.m; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.OptMarker.NoMarker";
      } else if (this.$tag === 1) {
        return "Opd01C3C8TerminalAdmissionAtomicity.OptMarker.YesMarker" + "(" + _dafny.toString(this.m) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.m, other.m);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptMarker.Default();
        }
      };
    }
  }

  $module.State = class State {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_State(owner, pendingStart, generation, displaced, translator, phase, stamp, running, marker, cause, history) {
      let $dt = new State(0);
      $dt.owner = owner;
      $dt.pendingStart = pendingStart;
      $dt.generation = generation;
      $dt.displaced = displaced;
      $dt.translator = translator;
      $dt.phase = phase;
      $dt.stamp = stamp;
      $dt.running = running;
      $dt.marker = marker;
      $dt.cause = cause;
      $dt.history = history;
      return $dt;
    }
    get is_State() { return this.$tag === 0; }
    get dtor_owner() { return this.owner; }
    get dtor_pendingStart() { return this.pendingStart; }
    get dtor_generation() { return this.generation; }
    get dtor_displaced() { return this.displaced; }
    get dtor_translator() { return this.translator; }
    get dtor_phase() { return this.phase; }
    get dtor_stamp() { return this.stamp; }
    get dtor_running() { return this.running; }
    get dtor_marker() { return this.marker; }
    get dtor_cause() { return this.cause; }
    get dtor_history() { return this.history; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.State.State" + "(" + _dafny.toString(this.owner) + ", " + _dafny.toString(this.pendingStart) + ", " + _dafny.toString(this.generation) + ", " + _dafny.toString(this.displaced) + ", " + _dafny.toString(this.translator) + ", " + _dafny.toString(this.phase) + ", " + _dafny.toString(this.stamp) + ", " + _dafny.toString(this.running) + ", " + _dafny.toString(this.marker) + ", " + _dafny.toString(this.cause) + ", " + _dafny.toString(this.history) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.owner, other.owner) && this.pendingStart === other.pendingStart && _dafny.areEqual(this.generation, other.generation) && _dafny.areEqual(this.displaced, other.displaced) && _dafny.areEqual(this.translator, other.translator) && _dafny.areEqual(this.phase, other.phase) && _dafny.areEqual(this.stamp, other.stamp) && this.running === other.running && _dafny.areEqual(this.marker, other.marker) && _dafny.areEqual(this.cause, other.cause) && _dafny.areEqual(this.history, other.history);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.Default(), false, _dafny.ZERO, Opd01C3C8TerminalAdmissionAtomicity.OptRun.Default(), Opd01C3C8TerminalAdmissionAtomicity.Translator.Default(), Opd01C3C8TerminalAdmissionAtomicity.Phase.Default(), _dafny.ZERO, false, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.Default(), Opd01C3C3TerminalApplicationAuthority.Cause.Default(), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return State.Default();
        }
      };
    }
  }

  $module.Occurrence = class Occurrence {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Occurrence(runId, bornGen) {
      let $dt = new Occurrence(0);
      $dt.runId = runId;
      $dt.bornGen = bornGen;
      return $dt;
    }
    get is_Occurrence() { return this.$tag === 0; }
    get dtor_runId() { return this.runId; }
    get dtor_bornGen() { return this.bornGen; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C3C8TerminalAdmissionAtomicity.Occurrence.Occurrence" + "(" + _dafny.toString(this.runId) + ", " + _dafny.toString(this.bornGen) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.runId, other.runId) && _dafny.areEqual(this.bornGen, other.bornGen);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C3C8TerminalAdmissionAtomicity.Occurrence.create_Occurrence(_dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Occurrence.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Opd01C3C8TerminalAdmissionAtomicity
let Opd01C9C1AcceptedOwnerLifecycle = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C9C1AcceptedOwnerLifecycle._default";
    }
    _parentTraits() {
      return [];
    }
    static TrustedActivation(st) {
      return Opd01C3C8TerminalAdmissionAtomicity.__default.Supersede(st);
    };
    static BoundBySuccessor(st, occ) {
      return Opd01C3C8TerminalAdmissionAtomicity.__default.BindStart(Opd01C9C1AcceptedOwnerLifecycle.__default.TrustedActivation(st), (occ).dtor_runId);
    };
    static AuthoritativePhase(tr, hold) {
      let _source0 = hold;
      {
        if (_source0.is_ValidHold) {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming();
        }
      }
      {
        let _source1 = tr;
        {
          if (_source1.is_NormalCompletion) {
            return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Completed();
          }
        }
        {
          if (_source1.is_AppliedInterruption) {
            return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable();
          }
        }
        {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming();
        }
      }
    };
    static ComposedWithAuthority(st, occ, interrupted, cause, tr, hold) {
      return Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal(Opd01C9C1AcceptedOwnerLifecycle.__default.BoundBySuccessor(st, occ), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun((occ).dtor_runId), interrupted, cause, Opd01C9C1AcceptedOwnerLifecycle.__default.AuthoritativePhase(tr, hold));
    };
    static PriorComposed(st, occ, interrupted, cause, committedPhase) {
      return Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal(Opd01C9C1AcceptedOwnerLifecycle.__default.BoundBySuccessor(st, occ), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun((occ).dtor_runId), interrupted, cause, committedPhase);
    };
    static IsAuthoritativeTerminalPhase(p) {
      return (_dafny.areEqual(p, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable())) || (_dafny.areEqual(p, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Completed()));
    };
    static EffectiveTerminal(st, arriving, interrupted, cause, phase) {
      if (Opd01C9C1AcceptedOwnerLifecycle.__default.IsAuthoritativeTerminalPhase((st).dtor_phase)) {
        return st;
      } else {
        return Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal(st, arriving, interrupted, cause, phase);
      }
    };
  };

  $module.TerminalResult = class TerminalResult {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NormalCompletion() {
      let $dt = new TerminalResult(0);
      return $dt;
    }
    static create_AppliedInterruption() {
      let $dt = new TerminalResult(1);
      return $dt;
    }
    static create_RequestedOnly() {
      let $dt = new TerminalResult(2);
      return $dt;
    }
    get is_NormalCompletion() { return this.$tag === 0; }
    get is_AppliedInterruption() { return this.$tag === 1; }
    get is_RequestedOnly() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield TerminalResult.create_NormalCompletion();
      yield TerminalResult.create_AppliedInterruption();
      yield TerminalResult.create_RequestedOnly();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1AcceptedOwnerLifecycle.TerminalResult.NormalCompletion";
      } else if (this.$tag === 1) {
        return "Opd01C9C1AcceptedOwnerLifecycle.TerminalResult.AppliedInterruption";
      } else if (this.$tag === 2) {
        return "Opd01C9C1AcceptedOwnerLifecycle.TerminalResult.RequestedOnly";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1AcceptedOwnerLifecycle.TerminalResult.create_NormalCompletion();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TerminalResult.Default();
        }
      };
    }
  }

  $module.Hold = class Hold {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoHold() {
      let $dt = new Hold(0);
      return $dt;
    }
    static create_ValidHold() {
      let $dt = new Hold(1);
      return $dt;
    }
    get is_NoHold() { return this.$tag === 0; }
    get is_ValidHold() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Hold.create_NoHold();
      yield Hold.create_ValidHold();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1AcceptedOwnerLifecycle.Hold.NoHold";
      } else if (this.$tag === 1) {
        return "Opd01C9C1AcceptedOwnerLifecycle.Hold.ValidHold";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1AcceptedOwnerLifecycle.Hold.create_NoHold();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Hold.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Opd01C9C1AcceptedOwnerLifecycle
let Opd01C9C1C4ComposedOwnerLifecycle = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C9C1C4ComposedOwnerLifecycle._default";
    }
    _parentTraits() {
      return [];
    }
    static ToC8Phase(p) {
      let _source0 = p;
      {
        if (_source0.is_TIdle) {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Idle();
        }
      }
      {
        if (_source0.is_TStreaming) {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming();
        }
      }
      {
        if (_source0.is_TAwaitingFollowup) {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming();
        }
      }
      {
        if (_source0.is_TResumable) {
          return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable();
        }
      }
      {
        return Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Completed();
      }
    };
    static InitTruthful(p) {
      if (_dafny.areEqual(p, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Idle())) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TIdle();
      } else if (_dafny.areEqual(p, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable())) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TResumable();
      } else if (_dafny.areEqual(p, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Completed())) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TCompleted();
      } else {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TStreaming();
      }
    };
    static IsTerminalAuthority(p) {
      return ((_dafny.areEqual(p, Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TResumable())) || (_dafny.areEqual(p, Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TCompleted()))) || (_dafny.areEqual(p, Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TAwaitingFollowup()));
    };
    static InitComp(base) {
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(base, Opd01C9C1C4ComposedOwnerLifecycle.__default.InitTruthful((base).dtor_phase), _dafny.ZERO);
    };
    static DerivedTruthfulPhase(c, obs, bc) {
      if (!(Opd01C3C8TerminalAdmissionAtomicity.__default.Admits((c).dtor_base, (obs).dtor_arriving))) {
        return (c).dtor_truthful;
      } else if (!_dafny.areEqual(((obs).dtor_terminal).dtor_outcome, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied())) {
        return (c).dtor_truthful;
      } else if ((bc).dtor_blockerOutstanding) {
        return (c).dtor_truthful;
      } else if ((obs).dtor_interrupted) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TResumable();
      } else if ((obs).dtor_committedResponse) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TCompleted();
      } else {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TAwaitingFollowup();
      }
    };
    static ComposedTerminal(c, obs, bc) {
      if (!(Opd01C3C8TerminalAdmissionAtomicity.__default.Admits((c).dtor_base, (obs).dtor_arriving))) {
        return c;
      } else {
        let _0_cause = Opd01C3C3TerminalApplicationAuthority.__default.ClassifyTerminal((obs).dtor_terminal);
        let _1_p = Opd01C9C1C4ComposedOwnerLifecycle.__default.DerivedTruthfulPhase(c, obs, bc);
        if (Opd01C9C1C4ComposedOwnerLifecycle.__default.IsTerminalAuthority((c).dtor_truthful)) {
          return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal((c).dtor_base, (obs).dtor_arriving, (obs).dtor_interrupted, _0_cause, Opd01C9C1C4ComposedOwnerLifecycle.__default.ToC8Phase((c).dtor_truthful)), (c).dtor_truthful, (c).dtor_effectiveCount);
        } else if (Opd01C9C1C4ComposedOwnerLifecycle.__default.IsTerminalAuthority(_1_p)) {
          return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal((c).dtor_base, (obs).dtor_arriving, (obs).dtor_interrupted, _0_cause, Opd01C9C1C4ComposedOwnerLifecycle.__default.ToC8Phase(_1_p)), _1_p, ((c).dtor_effectiveCount).plus(_dafny.ONE));
        } else {
          return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.ApplyTerminal((c).dtor_base, (obs).dtor_arriving, (obs).dtor_interrupted, _0_cause, Opd01C9C1C4ComposedOwnerLifecycle.__default.ToC8Phase((c).dtor_truthful)), (c).dtor_truthful, (c).dtor_effectiveCount);
        }
      }
    };
    static ComposedDeposit(c, obs) {
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.Deposit((c).dtor_base, (obs).dtor_arriving, (obs).dtor_interrupted), (c).dtor_truthful, (c).dtor_effectiveCount);
    };
    static ReleaseEligible(c, bc) {
      return (((((((c).dtor_base).dtor_marker).is_YesMarker) && ((((((c).dtor_base).dtor_marker).dtor_m).dtor_generation).isEqualTo(((c).dtor_base).dtor_generation))) && ((bc).dtor_scopeOk)) && ((bc).dtor_authorityOk)) && (!((bc).dtor_blockerOutstanding));
    };
    static MarkerDerivedPhase(c) {
      if (((((c).dtor_base).dtor_marker).is_YesMarker) && (((((c).dtor_base).dtor_marker).dtor_m).dtor_interrupted)) {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TResumable();
      } else {
        return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TAwaitingFollowup();
      }
    };
    static ComposedRelease(c, bc, cause) {
      if ((((c).dtor_base).dtor_marker).is_NoMarker) {
        return c;
      } else if (!(((((c).dtor_base).dtor_marker).dtor_m).dtor_generation).isEqualTo(((c).dtor_base).dtor_generation)) {
        return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.Release((c).dtor_base, Opd01C9C1C4ComposedOwnerLifecycle.__default.ToC8Phase((c).dtor_truthful), cause), (c).dtor_truthful, (c).dtor_effectiveCount);
      } else if (!((((bc).dtor_scopeOk) && ((bc).dtor_authorityOk)) && (!((bc).dtor_blockerOutstanding)))) {
        return c;
      } else if (Opd01C9C1C4ComposedOwnerLifecycle.__default.IsTerminalAuthority((c).dtor_truthful)) {
        return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.Release((c).dtor_base, ((c).dtor_base).dtor_phase, cause), (c).dtor_truthful, (c).dtor_effectiveCount);
      } else {
        let _0_p = Opd01C9C1C4ComposedOwnerLifecycle.__default.MarkerDerivedPhase(c);
        return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.Release((c).dtor_base, Opd01C9C1C4ComposedOwnerLifecycle.__default.ToC8Phase(_0_p), cause), _0_p, ((c).dtor_effectiveCount).plus(_dafny.ONE));
      }
    };
    static ComposedActivate(c) {
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.Supersede((c).dtor_base), (c).dtor_truthful, (c).dtor_effectiveCount);
    };
    static ComposedBind(c, runId) {
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.__default.BindStart((c).dtor_base, runId), (c).dtor_truthful, (c).dtor_effectiveCount);
    };
    static ComposedStep(c, opCurrent, input) {
      if (!(opCurrent)) {
        return c;
      } else {
        let _source0 = input;
        {
          if (_source0.is_IActivate) {
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedActivate(c);
          }
        }
        {
          if (_source0.is_IBind) {
            let _0_r = (_source0).runId;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedBind(c, _0_r);
          }
        }
        {
          if (_source0.is_ITerminal) {
            let _1_obs = (_source0).obs;
            let _2_bc = (_source0).bc;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedTerminal(c, _1_obs, _2_bc);
          }
        }
        {
          if (_source0.is_IDeposit) {
            let _3_obs = (_source0).obs;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedDeposit(c, _3_obs);
          }
        }
        {
          let _4_bc = (_source0).bc;
          let _5_cause = (_source0).cause;
          return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedRelease(c, _4_bc, _5_cause);
        }
      }
    };
    static SampleBoundState() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(_dafny.ONE), false, _dafny.ONE, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(false, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun()), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming(), _dafny.ONE, true, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), _dafny.Seq.of(_dafny.ONE));
    };
  };

  $module.TruthfulPhase = class TruthfulPhase {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TIdle() {
      let $dt = new TruthfulPhase(0);
      return $dt;
    }
    static create_TStreaming() {
      let $dt = new TruthfulPhase(1);
      return $dt;
    }
    static create_TAwaitingFollowup() {
      let $dt = new TruthfulPhase(2);
      return $dt;
    }
    static create_TResumable() {
      let $dt = new TruthfulPhase(3);
      return $dt;
    }
    static create_TCompleted() {
      let $dt = new TruthfulPhase(4);
      return $dt;
    }
    get is_TIdle() { return this.$tag === 0; }
    get is_TStreaming() { return this.$tag === 1; }
    get is_TAwaitingFollowup() { return this.$tag === 2; }
    get is_TResumable() { return this.$tag === 3; }
    get is_TCompleted() { return this.$tag === 4; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield TruthfulPhase.create_TIdle();
      yield TruthfulPhase.create_TStreaming();
      yield TruthfulPhase.create_TAwaitingFollowup();
      yield TruthfulPhase.create_TResumable();
      yield TruthfulPhase.create_TCompleted();
    }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.TIdle";
      } else if (this.$tag === 1) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.TStreaming";
      } else if (this.$tag === 2) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.TAwaitingFollowup";
      } else if (this.$tag === 3) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.TResumable";
      } else if (this.$tag === 4) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.TCompleted";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3;
      } else if (this.$tag === 4) {
        return other.$tag === 4;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TIdle();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TruthfulPhase.Default();
        }
      };
    }
  }

  $module.Comp = class Comp {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Comp(base, truthful, effectiveCount) {
      let $dt = new Comp(0);
      $dt.base = base;
      $dt.truthful = truthful;
      $dt.effectiveCount = effectiveCount;
      return $dt;
    }
    get is_Comp() { return this.$tag === 0; }
    get dtor_base() { return this.base; }
    get dtor_truthful() { return this.truthful; }
    get dtor_effectiveCount() { return this.effectiveCount; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.Comp.Comp" + "(" + _dafny.toString(this.base) + ", " + _dafny.toString(this.truthful) + ", " + _dafny.toString(this.effectiveCount) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.base, other.base) && _dafny.areEqual(this.truthful, other.truthful) && _dafny.areEqual(this.effectiveCount, other.effectiveCount);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.State.Default(), Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.Default(), _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Comp.Default();
        }
      };
    }
  }

  $module.TerminalObservation = class TerminalObservation {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TerminalObservation(arriving, terminal, interrupted, committedResponse) {
      let $dt = new TerminalObservation(0);
      $dt.arriving = arriving;
      $dt.terminal = terminal;
      $dt.interrupted = interrupted;
      $dt.committedResponse = committedResponse;
      return $dt;
    }
    get is_TerminalObservation() { return this.$tag === 0; }
    get dtor_arriving() { return this.arriving; }
    get dtor_terminal() { return this.terminal; }
    get dtor_interrupted() { return this.interrupted; }
    get dtor_committedResponse() { return this.committedResponse; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.TerminalObservation.TerminalObservation" + "(" + _dafny.toString(this.arriving) + ", " + _dafny.toString(this.terminal) + ", " + _dafny.toString(this.interrupted) + ", " + _dafny.toString(this.committedResponse) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.arriving, other.arriving) && _dafny.areEqual(this.terminal, other.terminal) && this.interrupted === other.interrupted && this.committedResponse === other.committedResponse;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C4ComposedOwnerLifecycle.TerminalObservation.create_TerminalObservation(Opd01C3C8TerminalAdmissionAtomicity.OptRun.Default(), Opd01C3C3TerminalApplicationAuthority.Terminal.Default(), false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return TerminalObservation.Default();
        }
      };
    }
  }

  $module.BlockerContext = class BlockerContext {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_BlockerContext(blockerOutstanding, scopeOk, authorityOk) {
      let $dt = new BlockerContext(0);
      $dt.blockerOutstanding = blockerOutstanding;
      $dt.scopeOk = scopeOk;
      $dt.authorityOk = authorityOk;
      return $dt;
    }
    get is_BlockerContext() { return this.$tag === 0; }
    get dtor_blockerOutstanding() { return this.blockerOutstanding; }
    get dtor_scopeOk() { return this.scopeOk; }
    get dtor_authorityOk() { return this.authorityOk; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.BlockerContext" + "(" + _dafny.toString(this.blockerOutstanding) + ", " + _dafny.toString(this.scopeOk) + ", " + _dafny.toString(this.authorityOk) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.blockerOutstanding === other.blockerOutstanding && this.scopeOk === other.scopeOk && this.authorityOk === other.authorityOk;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.create_BlockerContext(false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return BlockerContext.Default();
        }
      };
    }
  }

  $module.ComposedInput = class ComposedInput {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_IActivate() {
      let $dt = new ComposedInput(0);
      return $dt;
    }
    static create_IBind(runId, bornGen) {
      let $dt = new ComposedInput(1);
      $dt.runId = runId;
      $dt.bornGen = bornGen;
      return $dt;
    }
    static create_ITerminal(obs, bc) {
      let $dt = new ComposedInput(2);
      $dt.obs = obs;
      $dt.bc = bc;
      return $dt;
    }
    static create_IDeposit(obs) {
      let $dt = new ComposedInput(3);
      $dt.obs = obs;
      return $dt;
    }
    static create_IRelease(bc, cause) {
      let $dt = new ComposedInput(4);
      $dt.bc = bc;
      $dt.cause = cause;
      return $dt;
    }
    get is_IActivate() { return this.$tag === 0; }
    get is_IBind() { return this.$tag === 1; }
    get is_ITerminal() { return this.$tag === 2; }
    get is_IDeposit() { return this.$tag === 3; }
    get is_IRelease() { return this.$tag === 4; }
    get dtor_runId() { return this.runId; }
    get dtor_bornGen() { return this.bornGen; }
    get dtor_obs() { return this.obs; }
    get dtor_bc() { return this.bc; }
    get dtor_cause() { return this.cause; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.IActivate";
      } else if (this.$tag === 1) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.IBind" + "(" + _dafny.toString(this.runId) + ", " + _dafny.toString(this.bornGen) + ")";
      } else if (this.$tag === 2) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.ITerminal" + "(" + _dafny.toString(this.obs) + ", " + _dafny.toString(this.bc) + ")";
      } else if (this.$tag === 3) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.IDeposit" + "(" + _dafny.toString(this.obs) + ")";
      } else if (this.$tag === 4) {
        return "Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.IRelease" + "(" + _dafny.toString(this.bc) + ", " + _dafny.toString(this.cause) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.runId, other.runId) && _dafny.areEqual(this.bornGen, other.bornGen);
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.obs, other.obs) && _dafny.areEqual(this.bc, other.bc);
      } else if (this.$tag === 3) {
        return other.$tag === 3 && _dafny.areEqual(this.obs, other.obs);
      } else if (this.$tag === 4) {
        return other.$tag === 4 && _dafny.areEqual(this.bc, other.bc) && _dafny.areEqual(this.cause, other.cause);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C4ComposedOwnerLifecycle.ComposedInput.create_IActivate();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ComposedInput.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Opd01C9C1C4ComposedOwnerLifecycle
let Opd01C9C1C5ComposedOwnerLifecycle = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C9C1C5ComposedOwnerLifecycle._default";
    }
    _parentTraits() {
      return [];
    }
    static CommittedStreaming(c) {
      let _0_b = (c).dtor_base;
      return Opd01C9C1C4ComposedOwnerLifecycle.Comp.create_Comp(Opd01C3C8TerminalAdmissionAtomicity.State.create_State((_0_b).dtor_owner, (_0_b).dtor_pendingStart, (_0_b).dtor_generation, (_0_b).dtor_displaced, (_0_b).dtor_translator, Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming(), (_0_b).dtor_stamp, (_0_b).dtor_running, (_0_b).dtor_marker, (_0_b).dtor_cause, (_0_b).dtor_history), Opd01C9C1C4ComposedOwnerLifecycle.TruthfulPhase.create_TStreaming(), (c).dtor_effectiveCount);
    };
    static ActivationHook(c) {
      return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedActivate(c);
    };
    static TrustedActivation(c) {
      return Opd01C9C1C5ComposedOwnerLifecycle.__default.CommittedStreaming(Opd01C9C1C5ComposedOwnerLifecycle.__default.ActivationHook(c));
    };
    static ComposedStep5(c, opCurrent, input) {
      if (!(opCurrent)) {
        return c;
      } else {
        let _source0 = input;
        {
          if (_source0.is_IActivationHook) {
            return Opd01C9C1C5ComposedOwnerLifecycle.__default.ActivationHook(c);
          }
        }
        {
          if (_source0.is_ICommittedStreaming) {
            return Opd01C9C1C5ComposedOwnerLifecycle.__default.CommittedStreaming(c);
          }
        }
        {
          if (_source0.is_ITrustedActivation) {
            return Opd01C9C1C5ComposedOwnerLifecycle.__default.TrustedActivation(c);
          }
        }
        {
          if (_source0.is_IBind5) {
            let _0_r = (_source0).runId;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedBind(c, _0_r);
          }
        }
        {
          if (_source0.is_ITerminal5) {
            let _1_obs = (_source0).obs;
            let _2_bc = (_source0).bc;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedTerminal(c, _1_obs, _2_bc);
          }
        }
        {
          if (_source0.is_IDeposit5) {
            let _3_obs = (_source0).obs;
            return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedDeposit(c, _3_obs);
          }
        }
        {
          let _4_bc = (_source0).bc;
          let _5_cause = (_source0).cause;
          return Opd01C9C1C4ComposedOwnerLifecycle.__default.ComposedRelease(c, _4_bc, _5_cause);
        }
      }
    };
    static SampleBoundState5() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(_dafny.ONE), false, _dafny.ONE, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(false, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun()), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming(), _dafny.ONE, true, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), _dafny.Seq.of(_dafny.ONE));
    };
    static AppliedObs5(run, interrupted, committed) {
      return Opd01C9C1C4ComposedOwnerLifecycle.TerminalObservation.create_TerminalObservation(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(run), Opd01C3C3TerminalApplicationAuthority.Terminal.create_Terminal(Opd01C3C3TerminalApplicationAuthority.__default.AbortedStatus, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied(), Opd01C3C3TerminalApplicationAuthority.__default.StagnationReasonToken, Opd01C3C3TerminalApplicationAuthority.OptEval.create_YesEval(new BigNumber(11))), interrupted, committed);
    };
    static NoBlock5() {
      return Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.create_BlockerContext(false, true, true);
    };
  };

  $module.ComposedInput5 = class ComposedInput5 {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_IActivationHook() {
      let $dt = new ComposedInput5(0);
      return $dt;
    }
    static create_ICommittedStreaming() {
      let $dt = new ComposedInput5(1);
      return $dt;
    }
    static create_ITrustedActivation() {
      let $dt = new ComposedInput5(2);
      return $dt;
    }
    static create_IBind5(runId, bornGen) {
      let $dt = new ComposedInput5(3);
      $dt.runId = runId;
      $dt.bornGen = bornGen;
      return $dt;
    }
    static create_ITerminal5(obs, bc) {
      let $dt = new ComposedInput5(4);
      $dt.obs = obs;
      $dt.bc = bc;
      return $dt;
    }
    static create_IDeposit5(obs) {
      let $dt = new ComposedInput5(5);
      $dt.obs = obs;
      return $dt;
    }
    static create_IRelease5(bc, cause) {
      let $dt = new ComposedInput5(6);
      $dt.bc = bc;
      $dt.cause = cause;
      return $dt;
    }
    get is_IActivationHook() { return this.$tag === 0; }
    get is_ICommittedStreaming() { return this.$tag === 1; }
    get is_ITrustedActivation() { return this.$tag === 2; }
    get is_IBind5() { return this.$tag === 3; }
    get is_ITerminal5() { return this.$tag === 4; }
    get is_IDeposit5() { return this.$tag === 5; }
    get is_IRelease5() { return this.$tag === 6; }
    get dtor_runId() { return this.runId; }
    get dtor_bornGen() { return this.bornGen; }
    get dtor_obs() { return this.obs; }
    get dtor_bc() { return this.bc; }
    get dtor_cause() { return this.cause; }
    toString() {
      if (this.$tag === 0) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.IActivationHook";
      } else if (this.$tag === 1) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.ICommittedStreaming";
      } else if (this.$tag === 2) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.ITrustedActivation";
      } else if (this.$tag === 3) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.IBind5" + "(" + _dafny.toString(this.runId) + ", " + _dafny.toString(this.bornGen) + ")";
      } else if (this.$tag === 4) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.ITerminal5" + "(" + _dafny.toString(this.obs) + ", " + _dafny.toString(this.bc) + ")";
      } else if (this.$tag === 5) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.IDeposit5" + "(" + _dafny.toString(this.obs) + ")";
      } else if (this.$tag === 6) {
        return "Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.IRelease5" + "(" + _dafny.toString(this.bc) + ", " + _dafny.toString(this.cause) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3 && _dafny.areEqual(this.runId, other.runId) && _dafny.areEqual(this.bornGen, other.bornGen);
      } else if (this.$tag === 4) {
        return other.$tag === 4 && _dafny.areEqual(this.obs, other.obs) && _dafny.areEqual(this.bc, other.bc);
      } else if (this.$tag === 5) {
        return other.$tag === 5 && _dafny.areEqual(this.obs, other.obs);
      } else if (this.$tag === 6) {
        return other.$tag === 6 && _dafny.areEqual(this.bc, other.bc) && _dafny.areEqual(this.cause, other.cause);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_IActivationHook();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ComposedInput5.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Opd01C9C1C5ComposedOwnerLifecycle
let Opd01C9C1C6ComposedOwnerLifecycle = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C9C1C6ComposedOwnerLifecycle._default";
    }
    _parentTraits() {
      return [];
    }
    static AppliedObs6(run, interrupted, committed) {
      return Opd01C9C1C4ComposedOwnerLifecycle.TerminalObservation.create_TerminalObservation(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(run), Opd01C3C3TerminalApplicationAuthority.Terminal.create_Terminal(Opd01C3C3TerminalApplicationAuthority.__default.AbortedStatus, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied(), Opd01C3C3TerminalApplicationAuthority.__default.StagnationReasonToken, Opd01C3C3TerminalApplicationAuthority.OptEval.create_YesEval(new BigNumber(11))), interrupted, committed);
    };
    static NoBlock6() {
      return Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.create_BlockerContext(false, true, true);
    };
    static Block6() {
      return Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.create_BlockerContext(true, true, true);
    };
    static SettledBState6() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(new BigNumber(2)), false, new BigNumber(4), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(true, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(new BigNumber(2))), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Resumable(), new BigNumber(2), false, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_StagnationExhausted(), _dafny.Seq.of(_dafny.ONE, new BigNumber(2)));
    };
    static CPendingDisplacedB6() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), true, new BigNumber(5), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(new BigNumber(2)), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(true, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(new BigNumber(2))), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming(), new BigNumber(2), false, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_StagnationExhausted(), _dafny.Seq.of(_dafny.ONE, new BigNumber(2)));
    };
    static StreamingBoundC6() {
      return Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(new BigNumber(3)), false, new BigNumber(8), Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(false, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun()), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Streaming(), new BigNumber(4), true, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), _dafny.Seq.of(_dafny.ONE, new BigNumber(2), new BigNumber(3)));
    };
  };
  return $module;
})(); // end of module Opd01C9C1C6ComposedOwnerLifecycle
let Opd01C9C1C6Harness = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Opd01C9C1C6Harness._default";
    }
    _parentTraits() {
      return [];
    }
    static TP(p) {
      let _source0 = p;
      {
        if (_source0.is_TIdle) {
          return _dafny.Seq.UnicodeFromString("Idle");
        }
      }
      {
        if (_source0.is_TStreaming) {
          return _dafny.Seq.UnicodeFromString("Streaming");
        }
      }
      {
        if (_source0.is_TAwaitingFollowup) {
          return _dafny.Seq.UnicodeFromString("AwaitingFollowup");
        }
      }
      {
        if (_source0.is_TResumable) {
          return _dafny.Seq.UnicodeFromString("Resumable");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("Completed");
      }
    };
    static PH(p) {
      let _source0 = p;
      {
        if (_source0.is_Streaming) {
          return _dafny.Seq.UnicodeFromString("Streaming");
        }
      }
      {
        if (_source0.is_Resumable) {
          return _dafny.Seq.UnicodeFromString("Resumable");
        }
      }
      {
        if (_source0.is_Completed) {
          return _dafny.Seq.UnicodeFromString("Completed");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("Idle");
      }
    };
    static MB(m) {
      let _source0 = m;
      {
        if (_source0.is_NoMarker) {
          return _dafny.Seq.UnicodeFromString("false");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("true");
      }
    };
    static AppliedObs(run, interrupted, committed) {
      return Opd01C9C1C4ComposedOwnerLifecycle.TerminalObservation.create_TerminalObservation(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_YesRun(run), Opd01C3C3TerminalApplicationAuthority.Terminal.create_Terminal(Opd01C3C3TerminalApplicationAuthority.__default.AbortedStatus, Opd01C3C3TerminalApplicationAuthority.TerminalOutcome.create_Applied(), Opd01C3C3TerminalApplicationAuthority.__default.StagnationReasonToken, Opd01C3C3TerminalApplicationAuthority.OptEval.create_YesEval(new BigNumber(11))), interrupted, committed);
    };
    static NoBlock() {
      return Opd01C9C1C4ComposedOwnerLifecycle.BlockerContext.create_BlockerContext(false, true, true);
    };
    static EmitRow(id, c) {
      process.stdout.write((id).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|phase=")).toVerbatimString(false));
      process.stdout.write((Opd01C9C1C6Harness.__default.TP((c).dtor_truthful)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|c8phase=")).toVerbatimString(false));
      process.stdout.write((Opd01C9C1C6Harness.__default.PH(((c).dtor_base).dtor_phase)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|ownerBound=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((((c).dtor_base).dtor_owner).is_YesRun));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|ownerRun=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((((((c).dtor_base).dtor_owner).is_YesRun) ? ((((c).dtor_base).dtor_owner).dtor_r) : (_dafny.ZERO))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|pending=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((c).dtor_base).dtor_pendingStart));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|gen=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((c).dtor_base).dtor_generation));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|displacedBound=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((((c).dtor_base).dtor_displaced).is_YesRun));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|displacedRun=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((((((c).dtor_base).dtor_displaced).is_YesRun) ? ((((c).dtor_base).dtor_displaced).dtor_r) : (_dafny.ZERO))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|stamp=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((c).dtor_base).dtor_stamp));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|markerBound=")).toVerbatimString(false));
      process.stdout.write((Opd01C9C1C6Harness.__default.MB(((c).dtor_base).dtor_marker)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|eff=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((c).dtor_effectiveCount));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static Main(__noArgsParameter) {
      let _0_c0;
      _0_c0 = Opd01C9C1C4ComposedOwnerLifecycle.__default.InitComp(Opd01C3C8TerminalAdmissionAtomicity.State.create_State(Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), false, _dafny.ZERO, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun(), Opd01C3C8TerminalAdmissionAtomicity.Translator.create_Translator(false, Opd01C3C8TerminalAdmissionAtomicity.OptRun.create_NoRun()), Opd01C3C8TerminalAdmissionAtomicity.Phase.create_Idle(), _dafny.ZERO, false, Opd01C3C8TerminalAdmissionAtomicity.OptMarker.create_NoMarker(), Opd01C3C3TerminalApplicationAuthority.Cause.create_Unavailable(), _dafny.Seq.of()));
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S0_FRESH"), _0_c0);
      let _1_c1;
      _1_c1 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_0_c0, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITrustedActivation());
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S1_A_ACTIVATION"), _1_c1);
      let _2_c2;
      _2_c2 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_1_c1, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_IBind5(_dafny.ONE, _dafny.ONE));
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S2_A_BIND"), _2_c2);
      let _3_c3;
      _3_c3 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_2_c2, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITerminal5(Opd01C9C1C6Harness.__default.AppliedObs(_dafny.ONE, true, true), Opd01C9C1C6Harness.__default.NoBlock()));
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S3_A_TERMINAL"), _3_c3);
      let _4_c4;
      _4_c4 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_3_c3, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITrustedActivation());
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S4_B_ACTIVATION"), _4_c4);
      let _5_c5;
      _5_c5 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_4_c4, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_IBind5(new BigNumber(2), new BigNumber(2)));
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S5_B_BIND"), _5_c5);
      let _6_c6;
      _6_c6 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_5_c5, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITerminal5(Opd01C9C1C6Harness.__default.AppliedObs(new BigNumber(2), true, true), Opd01C9C1C6Harness.__default.NoBlock()));
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S6_B_TERMINAL"), _6_c6);
      let _7_c7;
      _7_c7 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_6_c6, false, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITrustedActivation());
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S7_ABANDONED_A_AFTER_B_SETTLED"), _7_c7);
      let _8_c8;
      _8_c8 = Opd01C9C1C5ComposedOwnerLifecycle.__default.ComposedStep5(_6_c6, true, Opd01C9C1C5ComposedOwnerLifecycle.ComposedInput5.create_ITrustedActivation());
      Opd01C9C1C6Harness.__default.EmitRow(_dafny.Seq.UnicodeFromString("S8_CURRENT_OPERATION_PROCEEDS"), _8_c8);
      return;
    }
  };
  return $module;
})(); // end of module Opd01C9C1C6Harness
let _module = (function() {
  let $module = {};

  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => Opd01C9C1C6Harness.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
