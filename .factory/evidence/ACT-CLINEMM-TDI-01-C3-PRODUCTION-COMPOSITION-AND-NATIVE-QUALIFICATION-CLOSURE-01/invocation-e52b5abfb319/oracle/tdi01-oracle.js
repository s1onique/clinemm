// Dafny program tdi01.correspondence-harness.dfy compiled into JavaScript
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
let _module = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "_module._default";
    }
    _parentTraits() {
      return [];
    }
    static ResolutionName(o) {
      let _source0 = o;
      {
        if (_source0.is_TdiResolved) {
          let _0_b = (_source0).bindingId;
          let _1_p = (_source0).projection;
          return _dafny.Seq.UnicodeFromString("RESOLVED");
        }
      }
      {
        let _2_reason = (_source0).reason;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("UNAVAILABLE:"), _2_reason);
      }
    };
    static AttemptName(r) {
      let _source0 = (r).dtor_outcome;
      {
        if (_source0.is_TdiSpawn) {
          let _0_p = (_source0).prepared;
          return _dafny.Seq.UnicodeFromString("SPAWN");
        }
      }
      {
        let _1_reason = (_source0).reason;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("REFUSE:"), _1_reason);
      }
    };
    static ReadinessName(v) {
      let _source0 = v;
      {
        if (_source0.is_TdiReady) {
          return _dafny.Seq.UnicodeFromString("READY");
        }
      }
      {
        if (_source0.is_TdiUnknown) {
          return _dafny.Seq.UnicodeFromString("UNKNOWN");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("KNOWN_UNAVAILABLE");
      }
    };
    static EmitResolution(key, dirs, available, reqs) {
      let _0_o;
      _0_o = _module.__default.TdiResolve(dirs, available, reqs, _dafny.ZERO);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|resolution=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ResolutionName(_0_o)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitAttempt(key, res, cwd, generation, currentCwd, currentGeneration) {
      let _0_r;
      _0_r = _module.__default.TdiAttempt(res, cwd, generation, currentCwd, currentGeneration);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|attempt=")).toVerbatimString(false));
      process.stdout.write((_module.__default.AttemptName(_0_r)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|spawns=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_0_r).dtor_spawns));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|fallback=")).toVerbatimString(false));
      process.stdout.write(((((_0_r).dtor_fallback) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitReadiness(key, res, p, currentGeneration, observed) {
      let _0_v;
      _0_v = _module.__default.TdiReadiness(res, p, currentGeneration, observed);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|readiness=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ReadinessName(_0_v)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static ComposeName(o) {
      let _source0 = o;
      {
        if (_source0.is_TdiResolved) {
          let _0_b = (_source0).bindingId;
          let _1_p = (_source0).projection;
          return _dafny.Seq.UnicodeFromString("RESOLVED");
        }
      }
      {
        let _2_reason = (_source0).reason;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("UNAVAILABLE:"), _2_reason);
      }
    };
    static ParityName(host, managed) {
      if (_module.__default.TdiParity(host, managed)) {
        return _dafny.Seq.UnicodeFromString("PARITY");
      } else {
        return _dafny.Seq.UnicodeFromString("NO_PARITY");
      }
    };
    static EmitComposeC1(key, sel, available, ident) {
      let _0_o;
      _0_o = _module.__default.TdiCompose(sel, available, ident);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|compose=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ComposeName(_0_o)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitResolveC1(key, dirs, available, ident, reqs) {
      let _0_o;
      _0_o = _module.__default.TdiResolveC1(dirs, available, ident, reqs);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|resolution=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ResolutionName(_0_o)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitReadinessC1(key, res, p, currentGeneration, observed, b, rev, sigs) {
      let _0_v;
      _0_v = _module.__default.TdiReadinessC1(res, p, currentGeneration, observed, b, rev, sigs);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|readiness=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ReadinessName(_0_v)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitParity(key, host, managed) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|parity=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ParityName(host, managed)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static ProjectionName(f) {
      if (_module.__default.TdiProjectionAccepted(f)) {
        return _dafny.Seq.UnicodeFromString("ACCEPTED");
      } else {
        return _dafny.Seq.UnicodeFromString("REJECTED");
      }
    };
    static EmitProjectionC1(key, f) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|projection=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ProjectionName(f)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static AuthorityName(g, res) {
      if ((_module.__default.TdiGrantsAfter(g, res)).equals(g)) {
        return _dafny.Seq.UnicodeFromString("UNCHANGED");
      } else {
        return _dafny.Seq.UnicodeFromString("CHANGED");
      }
    };
    static EmitAuthorityC1(key, g, res) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|authority=")).toVerbatimString(false));
      process.stdout.write((_module.__default.AuthorityName(g, res)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitOriginC3(key, o, available, ident) {
      let _0_out;
      _0_out = _module.__default.TdiComposeOrigin(o, available, ident);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|compose=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ComposeName(_0_out)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitResolveC3(key, dirs, available, content, version, reqs) {
      let _0_o;
      _0_o = _module.__default.TdiResolveC3(dirs, available, content, version, reqs, _dafny.ZERO);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|resolution=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ResolutionName(_0_o)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitReceiptC3(key, r, cb, cr, ci) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|receipt=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.TdiReceiptAcceptedC3(r, cb, cr, ci)) ? (_dafny.Seq.UnicodeFromString("ACCEPTED")) : (_dafny.Seq.UnicodeFromString("REJECTED")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EffectiveDecisionName(e) {
      let _source0 = e;
      {
        if (_source0.is_TdiEffResolved) {
          return _dafny.Seq.UnicodeFromString("RESOLVED");
        }
      }
      {
        let _0_reason = (_source0).reason;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("UNAVAILABLE:"), _0_reason);
      }
    };
    static ProducerExecutedName(e) {
      let _source0 = e;
      {
        if (_source0.is_TdiEffResolved) {
          return _dafny.Seq.UnicodeFromString("true");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("false");
      }
    };
    static ProducerInvocations(e) {
      let _source0 = e;
      {
        if (_source0.is_TdiEffResolved) {
          return _dafny.ONE;
        }
      }
      {
        return _dafny.ZERO;
      }
    };
    static LegacyProvenance(sel) {
      let _source0 = sel;
      {
        if (_source0.is_TdiNoSelection) {
          return _dafny.Seq.UnicodeFromString("default-ambient");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("configured");
      }
    };
    static EmitEffectiveC4(key, st, obs) {
      let _0_pair;
      _0_pair = _module.__default.TdiObserveEffective(st, obs);
      let _1_res;
      _1_res = (_0_pair)[1];
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|effective=")).toVerbatimString(false));
      process.stdout.write((_module.__default.EffectiveDecisionName(_1_res)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitProducerC4(key, st, obs) {
      let _0_pair;
      _0_pair = _module.__default.TdiObserveEffective(st, obs);
      let _1_res;
      _1_res = (_0_pair)[1];
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|executed=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ProducerExecutedName(_1_res)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|invocations=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.ProducerInvocations(_1_res)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitReceiptC4(key, r, cb, cr, ci) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|origin=model_only|receipt=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.TdiReceiptAcceptedC4(r, cb, cr, ci)) ? (_dafny.Seq.UnicodeFromString("ACCEPTED")) : (_dafny.Seq.UnicodeFromString("REJECTED")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static Main(__noArgsParameter) {
      let _0_reqs;
      _0_reqs = _dafny.Seq.of(_dafny.Seq.UnicodeFromString("node"));
      let _1_emptyReq;
      _1_emptyReq = _dafny.Seq.of();
      let _2_proj;
      _2_proj = _dafny.Seq.of(_dafny.Seq.UnicodeFromString("/admitted/bin"));
      _module.__default.EmitResolution(_dafny.Seq.UnicodeFromString("RES-UNIQUE"), _2_proj, _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node"))), _0_reqs);
      _module.__default.EmitResolution(_dafny.Seq.UnicodeFromString("RES-EMPTY-REQUIREMENTS"), _2_proj, _dafny.Set.fromElements(), _1_emptyReq);
      _module.__default.EmitResolution(_dafny.Seq.UnicodeFromString("RES-MISSING"), _2_proj, _dafny.Set.fromElements(), _0_reqs);
      _module.__default.EmitResolution(_dafny.Seq.UnicodeFromString("RES-AMBIGUOUS"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("/admitted/b")), _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")), _dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node"))), _0_reqs);
      _module.__default.EmitResolution(_dafny.Seq.UnicodeFromString("RES-FOREIGN-DIR-DOES-NOT-RESOLVE"), _2_proj, _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/not/admitted/bin"), _dafny.Seq.UnicodeFromString("node"))), _0_reqs);
      let _3_cwd;
      _3_cwd = _dafny.Seq.UnicodeFromString("/w");
      _module.__default.EmitAttempt(_dafny.Seq.UnicodeFromString("ATT-RESOLVED-IN-CONTEXT"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _3_cwd, new BigNumber(7), _3_cwd, new BigNumber(7));
      _module.__default.EmitAttempt(_dafny.Seq.UnicodeFromString("ATT-UNAVAILABLE-NO-SPAWN"), _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing")), _3_cwd, new BigNumber(7), _3_cwd, new BigNumber(7));
      _module.__default.EmitAttempt(_dafny.Seq.UnicodeFromString("ATT-SUPERSEDED-GENERATION"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _3_cwd, new BigNumber(7), _3_cwd, new BigNumber(8));
      _module.__default.EmitAttempt(_dafny.Seq.UnicodeFromString("ATT-SUPERSEDED-CWD"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _3_cwd, new BigNumber(7), _dafny.Seq.UnicodeFromString("/other"), new BigNumber(7));
      let _4_p;
      _4_p = _module.__default.TdiPrepare(_dafny.Seq.UnicodeFromString("tb"), _2_proj, _3_cwd, new BigNumber(7));
      _module.__default.EmitReadiness(_dafny.Seq.UnicodeFromString("RD-READY-OBSERVED-SAME-GEN"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _4_p, new BigNumber(7), true);
      _module.__default.EmitReadiness(_dafny.Seq.UnicodeFromString("RD-STALE-GENERATION"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _4_p, new BigNumber(8), true);
      _module.__default.EmitReadiness(_dafny.Seq.UnicodeFromString("RD-UNOBSERVED"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _4_p, new BigNumber(7), false);
      _module.__default.EmitReadiness(_dafny.Seq.UnicodeFromString("RD-UNAVAILABLE"), _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing")), _4_p, new BigNumber(7), true);
      let _5_allowList;
      _5_allowList = _dafny.Set.fromElements(_dafny.Seq.UnicodeFromString("PATH"), _dafny.Seq.UnicodeFromString("HOME"), _dafny.Seq.UnicodeFromString("LANG"));
      let _6_baseline;
      _6_baseline = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Seq.UnicodeFromString("HOME"),_dafny.Seq.UnicodeFromString("/h")).updateUnsafe(_dafny.Seq.UnicodeFromString("LANG"),_dafny.Seq.UnicodeFromString("C")).updateUnsafe(_dafny.Seq.UnicodeFromString("PATH"),_dafny.Seq.UnicodeFromString("/usr/bin"));
      let _7_ambient;
      _7_ambient = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Seq.UnicodeFromString("PATH"),_dafny.Seq.UnicodeFromString("/ambient/bin")).updateUnsafe(_dafny.Seq.UnicodeFromString("AWS_SECRET_ACCESS_KEY"),_dafny.Seq.UnicodeFromString("x")).updateUnsafe(_dafny.Seq.UnicodeFromString("HOME"),_dafny.Seq.UnicodeFromString("/h2")).updateUnsafe(_dafny.Seq.UnicodeFromString("LANG"),_dafny.Seq.UnicodeFromString("C"));
      let _8_projected;
      _8_projected = _module.__default.TdiMaterialize(_5_allowList, _6_baseline, _7_ambient, _module.TdiProjection.create_TdiProjected(_2_proj));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|ENV-PROJECTION-WINS|origin=model_only|pathIsProjection=")).toVerbatimString(false));
      process.stdout.write((((_dafny.areEqual((_8_projected).get(_module.__default.TdiPathKey), _module.__default.TdiJoined(_2_proj))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      let _9_leaked;
      if ((_8_projected).contains(_dafny.Seq.UnicodeFromString("AWS_SECRET_ACCESS_KEY"))) {
        _9_leaked = !_dafny.areEqual((_8_projected).get(_dafny.Seq.UnicodeFromString("AWS_SECRET_ACCESS_KEY")), _dafny.Seq.UnicodeFromString(""));
      } else {
        _9_leaked = false;
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|ENV-NO-AMBIENT-SECRET|origin=model_only|leaked=")).toVerbatimString(false));
      process.stdout.write((((_9_leaked) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      let _10_unprojected;
      _10_unprojected = _module.__default.TdiMaterialize(_5_allowList, _6_baseline, _7_ambient, _module.TdiProjection.create_TdiUnprojected());
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|ENV-LEGACY-AMBIENT-PATH|origin=model_only|pathIsAmbient=")).toVerbatimString(false));
      process.stdout.write((((_dafny.areEqual((_10_unprojected).get(_module.__default.TdiPathKey), (_7_ambient).get(_module.__default.TdiPathKey))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      let _11_wrong;
      _11_wrong = _module.__default.TdiMaterializeWrongOrder(_5_allowList, _6_baseline, _7_ambient, _2_proj);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|ENV-WRONG-ORDER-LOSES-BINDING|origin=model_only|pathIsProjection=")).toVerbatimString(false));
      process.stdout.write((((_dafny.areEqual((_11_wrong).get(_module.__default.TdiPathKey), _module.__default.TdiJoined(_2_proj))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      let _12_pin;
      _12_pin = _dafny.Seq.UnicodeFromString("v22.11.0");
      let _13_otherPin;
      _13_otherPin = _dafny.Seq.UnicodeFromString("v9.9.9");
      let _14_availOne;
      _14_availOne = _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")));
      let _15_identOk;
      _15_identOk = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_12_pin);
      let _16_identWrong;
      _16_identWrong = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_13_otherPin);
      let _17_pinned;
      _17_pinned = _dafny.Seq.of(_module.TdiReq.create_TdiReq(_dafny.Seq.UnicodeFromString("node"), _12_pin));
      let _18_unpinned;
      _18_unpinned = _dafny.Seq.of(_module.TdiReq.create_TdiReq(_dafny.Seq.UnicodeFromString("node"), _dafny.Seq.UnicodeFromString("")));
      let _19_noReq;
      _19_noReq = _dafny.Seq.of();
      _module.__default.EmitComposeC1(_dafny.Seq.UnicodeFromString("C01-ABSENT-SELECTION"), _module.TdiSelection.create_TdiNoSelection(), _14_availOne, _15_identOk);
      _module.__default.EmitComposeC1(_dafny.Seq.UnicodeFromString("C01-CONFIGURED-RESOLVED"), _module.TdiSelection.create_TdiSelected(_2_proj, _17_pinned), _14_availOne, _15_identOk);
      _module.__default.EmitComposeC1(_dafny.Seq.UnicodeFromString("C01-CONFIGURED-UNAVAILABLE"), _module.TdiSelection.create_TdiSelected(_2_proj, _19_noReq), _14_availOne, _15_identOk);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-PINNED-MATCH"), _2_proj, _14_availOne, _15_identOk, _17_pinned);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-WRONG-IDENTITY"), _2_proj, _14_availOne, _16_identWrong, _17_pinned);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-EMPTY-INVENTORY"), _2_proj, _14_availOne, _15_identOk, _19_noReq);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-EMPTY-PROJECTION"), _dafny.Seq.of(), _14_availOne, _15_identOk, _17_pinned);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-MISSING"), _2_proj, _dafny.Set.fromElements(), _15_identOk, _17_pinned);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-AMBIGUOUS"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("/admitted/b")), _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")), _dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node"))), _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")),_12_pin).updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node")),_12_pin), _17_pinned);
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C02-UNPINNED-LEGACY"), _2_proj, _14_availOne, _16_identWrong, _18_unpinned);
      let _20_bSame;
      _20_bSame = _module.TdiBound.create_TdiBound(_dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      let _21_bOtherRev;
      _21_bOtherRev = _module.TdiBound.create_TdiBound(_dafny.Seq.UnicodeFromString("cfg:r2"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      let _22_bOtherSig;
      _22_bOtherSig = _module.TdiBound.create_TdiBound(_dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig2")));
      let _23_pp;
      _23_pp = _module.__default.TdiPrepare(_dafny.Seq.UnicodeFromString("tb"), _2_proj, _3_cwd, new BigNumber(7));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C04-UNCHANGED-READY"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _23_pp, new BigNumber(7), true, _20_bSame, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C04-CHANGED-REVISION-NOT-READY"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _23_pp, new BigNumber(7), true, _21_bOtherRev, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C04-CHANGED-IDENTITY-NOT-READY"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _23_pp, new BigNumber(7), true, _22_bOtherSig, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C04-STALE-GENERATION-NOT-READY"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _23_pp, new BigNumber(8), true, _20_bSame, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C04-UNOBSERVED-NOT-READY"), _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj), _23_pp, new BigNumber(7), false, _20_bSame, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitReadinessC1(_dafny.Seq.UnicodeFromString("C06-UNAVAILABLE-ALWAYS-KNOWN"), _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing")), _23_pp, new BigNumber(7), true, _20_bSame, _dafny.Seq.UnicodeFromString("cfg:r1"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")));
      _module.__default.EmitParity(_dafny.Seq.UnicodeFromString("C05-SAME-IDENTITY-PARITY"), _module.TdiRoute.create_TdiRoute(true, _12_pin), _module.TdiRoute.create_TdiRoute(true, _12_pin));
      _module.__default.EmitParity(_dafny.Seq.UnicodeFromString("C05-HOST-ONLY-NO-PARITY"), _module.TdiRoute.create_TdiRoute(true, _12_pin), _module.TdiRoute.create_TdiRoute(false, _dafny.Seq.UnicodeFromString("")));
      _module.__default.EmitParity(_dafny.Seq.UnicodeFromString("C05-DIFFERENT-IDENTITY-NO-PARITY"), _module.TdiRoute.create_TdiRoute(true, _12_pin), _module.TdiRoute.create_TdiRoute(true, _13_otherPin));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-CANONICAL-ACCEPTED"), _module.TdiProjFacts.create_TdiProjFacts(true, true, true, true, true, true));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-RELATIVE-REJECTED"), _module.TdiProjFacts.create_TdiProjFacts(true, true, true, false, true, true));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-EMPTY-ENTRY-REJECTED"), _module.TdiProjFacts.create_TdiProjFacts(true, false, true, true, true, true));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-SEPARATOR-REJECTED"), _module.TdiProjFacts.create_TdiProjFacts(true, true, false, true, true, true));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-ALIAS-REJECTED"), _module.TdiProjFacts.create_TdiProjFacts(true, true, true, true, false, true));
      _module.__default.EmitProjectionC1(_dafny.Seq.UnicodeFromString("C03-WRITABLE-REJECTED"), _module.TdiProjFacts.create_TdiProjFacts(true, true, true, true, true, false));
      _module.__default.EmitResolveC1(_dafny.Seq.UnicodeFromString("C05-DESCENDANT-INTERPRETER-RESOLVED"), _2_proj, _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")), _dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("sh"))), _15_identOk, _17_pinned);
      let _24_g0;
      _24_g0 = _dafny.Set.fromElements(_dafny.Seq.UnicodeFromString("/admitted/bin/node"));
      _module.__default.EmitAuthorityC1(_dafny.Seq.UnicodeFromString("C06-AUTHORITY-UNCHANGED-RESOLVED"), _24_g0, _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), _2_proj));
      _module.__default.EmitAuthorityC1(_dafny.Seq.UnicodeFromString("C06-AUTHORITY-UNCHANGED-UNAVAILABLE"), _24_g0, _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing")));
      let _25_c3rev;
      _25_c3rev = _dafny.Seq.UnicodeFromString("cfg:r1");
      let _26_c3otherrev;
      _26_c3otherrev = _dafny.Seq.UnicodeFromString("cfg:r2");
      let _27_idOk;
      _27_idOk = _dafny.Seq.UnicodeFromString("sha-ok");
      let _28_idWrong;
      _28_idWrong = _dafny.Seq.UnicodeFromString("sha-wrong");
      let _29_verOk;
      _29_verOk = _dafny.Seq.UnicodeFromString("v22.11.0");
      let _30_verWrong;
      _30_verWrong = _dafny.Seq.UnicodeFromString("v9.9.9");
      let _31_oneAvail;
      _31_oneAvail = _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")));
      let _32_noAvail;
      _32_noAvail = _dafny.Set.fromElements();
      let _33_contentOk;
      _33_contentOk = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_27_idOk);
      let _34_contentWrong;
      _34_contentWrong = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_28_idWrong);
      let _35_versionOk;
      _35_versionOk = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_29_verOk);
      let _36_versionWrong;
      _36_versionWrong = _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/bin"), _dafny.Seq.UnicodeFromString("node")),_30_verWrong);
      let _37_reqPin;
      _37_reqPin = _dafny.Seq.of(_module.TdiReqC3.create_TdiReqC3(_dafny.Seq.UnicodeFromString("node"), _29_verOk, _27_idOk));
      _module.__default.EmitOriginC3(_dafny.Seq.UnicodeFromString("K01-CONFIGURED-ORIGIN-RESOLVED"), _module.TdiOrigin.create_TdiOriginConfigured(_2_proj, _dafny.Seq.of(_module.TdiReq.create_TdiReq(_dafny.Seq.UnicodeFromString("node"), _29_verOk)), _25_c3rev), _31_oneAvail, _15_identOk);
      _module.__default.EmitOriginC3(_dafny.Seq.UnicodeFromString("K01-UNCONFIGURED-LEGACY"), _module.TdiOrigin.create_TdiOriginUnconfigured(), _31_oneAvail, _15_identOk);
      _module.__default.EmitOriginC3(_dafny.Seq.UnicodeFromString("K01-INVALID-FAILCLOSED"), _module.TdiOrigin.create_TdiOriginInvalid(_dafny.Seq.UnicodeFromString("configuration_required_invalid"), _25_c3rev), _31_oneAvail, _15_identOk);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|K01-INVALID-DISTINCT|origin=model_only|distinct=")).toVerbatimString(false));
      process.stdout.write((((!_dafny.areEqual(_module.__default.TdiComposeOrigin(_module.TdiOrigin.create_TdiOriginInvalid(_dafny.Seq.UnicodeFromString("configuration_required_invalid"), _25_c3rev), _31_oneAvail, _15_identOk), _module.__default.TdiComposeOrigin(_module.TdiOrigin.create_TdiOriginUnconfigured(), _31_oneAvail, _15_identOk))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|K01-REVISION-CHANGES|origin=model_only|changed=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.TdiReusable(_module.TdiBound.create_TdiBound(_25_c3rev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1"))), _26_c3otherrev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")))) ? (_dafny.Seq.UnicodeFromString("false")) : (_dafny.Seq.UnicodeFromString("true")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-EXACT-IDENTITY-MATCH"), _2_proj, _31_oneAvail, _33_contentOk, _35_versionOk, _37_reqPin);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-OMITTED-VERSION"), _2_proj, _31_oneAvail, _33_contentOk, _35_versionOk, _dafny.Seq.of(_module.TdiReqC3.create_TdiReqC3(_dafny.Seq.UnicodeFromString("node"), _dafny.Seq.UnicodeFromString(""), _27_idOk)));
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-OMITTED-IDENTITY"), _2_proj, _31_oneAvail, _33_contentOk, _35_versionOk, _dafny.Seq.of(_module.TdiReqC3.create_TdiReqC3(_dafny.Seq.UnicodeFromString("node"), _29_verOk, _dafny.Seq.UnicodeFromString(""))));
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-UNPINNED-REFUSED"), _2_proj, _31_oneAvail, _33_contentOk, _35_versionOk, _dafny.Seq.of(_module.TdiReqC3.create_TdiReqC3(_dafny.Seq.UnicodeFromString("node"), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""))));
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-WRONG-VERSION"), _2_proj, _31_oneAvail, _33_contentOk, _36_versionWrong, _37_reqPin);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-SAME-VERSION-WRONG-BYTES"), _2_proj, _31_oneAvail, _34_contentWrong, _35_versionOk, _37_reqPin);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-AMBIGUOUS"), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("/admitted/b")), _dafny.Set.fromElements(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")), _dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node"))), _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")),_27_idOk).updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node")),_27_idOk), _dafny.Map.Empty.slice().updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/a"), _dafny.Seq.UnicodeFromString("node")),_29_verOk).updateUnsafe(_dafny.Tuple.of(_dafny.Seq.UnicodeFromString("/admitted/b"), _dafny.Seq.UnicodeFromString("node")),_29_verOk), _37_reqPin);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K02-MISSING"), _2_proj, _32_noAvail, _33_contentOk, _35_versionOk, _37_reqPin);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|K03-RETARGET-INVALIDATES|origin=model_only|reusable=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.TdiReusable(_module.TdiBound.create_TdiBound(_25_c3rev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig2"))), _25_c3rev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1")))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|K03-SAME-PATH-REPLACEMENT-INVALIDATES|origin=model_only|reusable=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.TdiReusable(_module.TdiBound.create_TdiBound(_25_c3rev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1"))), _25_c3rev, _dafny.Seq.of(_dafny.Seq.UnicodeFromString("sig1-changed")))) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitReceiptC3(_dafny.Seq.UnicodeFromString("K04-SAME-BINDING-ACCEPTED"), _module.TdiReceiptC3.create_TdiReceiptC3(_dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _29_verOk), _dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _29_verOk);
      _module.__default.EmitReceiptC3(_dafny.Seq.UnicodeFromString("K04-DIFFERENT-BINDING-REJECTED"), _module.TdiReceiptC3.create_TdiReceiptC3(_dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _29_verOk), _dafny.Seq.UnicodeFromString("ee:2"), _25_c3rev, _29_verOk);
      _module.__default.EmitReceiptC3(_dafny.Seq.UnicodeFromString("K04-OLD-REVISION-REJECTED"), _module.TdiReceiptC3.create_TdiReceiptC3(_dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _29_verOk), _dafny.Seq.UnicodeFromString("ee:1"), _26_c3otherrev, _29_verOk);
      _module.__default.EmitReceiptC3(_dafny.Seq.UnicodeFromString("K04-DIFFERENT-IDENTITY-REJECTED"), _module.TdiReceiptC3.create_TdiReceiptC3(_dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _29_verOk), _dafny.Seq.UnicodeFromString("ee:1"), _25_c3rev, _30_verWrong);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K05-DIRECT-CONFIGURED-LOOKUP"), _2_proj, _31_oneAvail, _33_contentOk, _35_versionOk, _37_reqPin);
      _module.__default.EmitResolveC3(_dafny.Seq.UnicodeFromString("K05-CONFIGURED-UNAVAILABLE-NO-FALLBACK"), _2_proj, _32_noAvail, _33_contentOk, _35_versionOk, _37_reqPin);
      let _38_id1;
      _38_id1 = _dafny.Seq.UnicodeFromString("tb:1");
      let _39_stValid;
      _39_stValid = _module.TdiEffState.create_TdiEffState(_38_id1, _dafny.ONE, _dafny.ONE);
      _module.__default.EmitEffectiveC4(_dafny.Seq.UnicodeFromString("C4R01-INITIAL-VALID"), _39_stValid, _module.TdiAuthObs.create_TdiAuthResolved(_38_id1));
      _module.__default.EmitEffectiveC4(_dafny.Seq.UnicodeFromString("C4R01-RETARGET-UNAVAILABLE"), _39_stValid, _module.TdiAuthObs.create_TdiAuthUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch")));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|C4R01-OLD-BINDING-INVALIDATED|origin=model_only|invalidated=")).toVerbatimString(false));
      process.stdout.write((((((_module.__default.TdiStepState(_39_stValid, _module.TdiAuthObs.create_TdiAuthUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch")))).dtor_binding).isEqualTo(_dafny.ZERO)) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|C4R03-UNCHANGED-STABLE|origin=model_only|stable=")).toVerbatimString(false));
      process.stdout.write(((((_module.__default.TdiEffBindingId(_module.__default.TdiStepBinding(_39_stValid, _module.TdiAuthObs.create_TdiAuthResolved(_38_id1)))).isEqualTo((_39_stValid).dtor_binding)) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitProducerC4(_dafny.Seq.UnicodeFromString("C4R02-PRODUCER-EXECUTES-WHEN-VALID"), _39_stValid, _module.TdiAuthObs.create_TdiAuthResolved(_38_id1));
      _module.__default.EmitReceiptC4(_dafny.Seq.UnicodeFromString("C4R02-CURRENT-BINDING-RECEIPT-ACCEPTED"), _module.TdiReceiptC4.create_TdiReceiptC4((_39_stValid).dtor_binding, _25_c3rev, _29_verOk), (_39_stValid).dtor_binding, _25_c3rev, _29_verOk);
      _module.__default.EmitProducerC4(_dafny.Seq.UnicodeFromString("C4R02-PRODUCER-REFUSES-BEFORE-INVOKING"), _39_stValid, _module.TdiAuthObs.create_TdiAuthUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch")));
      _module.__default.EmitReceiptC4(_dafny.Seq.UnicodeFromString("C4R02-STALE-RECEIPT-NOT-QUALIFY-AFTER-RETARGET"), _module.TdiReceiptC4.create_TdiReceiptC4((_39_stValid).dtor_binding, _25_c3rev, _29_verOk), (_module.__default.TdiStepState(_39_stValid, _module.TdiAuthObs.create_TdiAuthUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch")))).dtor_binding, _25_c3rev, _29_verOk);
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|C4R04-RECOVERY-NEW-BINDING|origin=model_only|newBinding=")).toVerbatimString(false));
      process.stdout.write((((!(_module.__default.TdiEffBindingId(_module.__default.TdiRecoverBinding(_39_stValid, _38_id1, _dafny.Seq.UnicodeFromString("tool_content_mismatch")))).isEqualTo((_39_stValid).dtor_binding)) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitReceiptC4(_dafny.Seq.UnicodeFromString("C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED"), _module.TdiReceiptC4.create_TdiReceiptC4((_39_stValid).dtor_binding, _25_c3rev, _29_verOk), _module.__default.TdiEffBindingId(_module.__default.TdiRecoverBinding(_39_stValid, _38_id1, _dafny.Seq.UnicodeFromString("tool_content_mismatch"))), _25_c3rev, _29_verOk);
      _module.__default.EmitEffectiveC4(_dafny.Seq.UnicodeFromString("C4R05-INVALID-CONFIGURED-UNAVAILABLE"), _39_stValid, _module.TdiAuthObs.create_TdiAuthUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch")));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TDI01_ROW|C4R05-AMBIENT-UNCHANGED-LANE|origin=model_only|provenance=")).toVerbatimString(false));
      process.stdout.write((_module.__default.LegacyProvenance(_module.TdiSelection.create_TdiNoSelection())).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static TdiIsResolved(o) {
      return (o).is_TdiResolved;
    };
    static TdiIsUnavailable(o) {
      return (o).is_TdiUnavailable;
    };
    static Matches(dirs, available, tool) {
      return function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (dirs).Elements) {
          let _0_d = _compr_0;
          if ((_dafny.Seq.contains(dirs, _0_d)) && ((available).contains(_dafny.Tuple.of(_0_d, tool)))) {
            _coll0.add(_0_d);
          }
        }
        return _coll0;
      }();
    };
    static TdiResolve(dirs, available, reqs, i) {
      TAIL_CALL_START: while (true) {
        if ((i).isEqualTo(new BigNumber((reqs).length))) {
          return _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), dirs);
        } else {
          let _0_t = (reqs)[i];
          let _1_n = new BigNumber((_module.__default.Matches(dirs, available, _0_t)).length);
          if ((_1_n).isEqualTo(_dafny.ZERO)) {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing"));
          } else if ((_dafny.ONE).isLessThan(_1_n)) {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_ambiguous"));
          } else {
            let _in0 = dirs;
            let _in1 = available;
            let _in2 = reqs;
            let _in3 = (i).plus(_dafny.ONE);
            dirs = _in0;
            available = _in1;
            reqs = _in2;
            i = _in3;
            continue TAIL_CALL_START;
          }
        }
      }
    };
    static TdiResolveChecked(valid, dirs, available, reqs) {
      if (!(valid)) {
        return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("toolchain_projection_entry_invalid"));
      } else {
        return _module.__default.TdiResolve(dirs, available, reqs, _dafny.ZERO);
      }
    };
    static TdiPrepare(bindingId, projection, cwd, generation) {
      return _module.TdiPrepared.create_TdiPrepared(projection, cwd, bindingId, generation);
    };
    static TdiAdmit(p, currentCwd, currentGeneration) {
      return (((p).dtor_generation).isEqualTo(currentGeneration)) && (_dafny.areEqual((p).dtor_cwd, currentCwd));
    };
    static TdiAttempt(res, cwd, generation, currentCwd, currentGeneration) {
      let _source0 = res;
      {
        if (_source0.is_TdiUnavailable) {
          let _0_reason = (_source0).reason;
          return _module.TdiAttemptResult.create_TdiAttemptResult(_module.TdiLaunchOutcome.create_TdiRefuse(_0_reason), _dafny.ZERO, false);
        }
      }
      {
        let _1_bindingId = (_source0).bindingId;
        let _2_projection = (_source0).projection;
        let _3_p = _module.__default.TdiPrepare(_1_bindingId, _2_projection, cwd, generation);
        if (_module.__default.TdiAdmit(_3_p, currentCwd, currentGeneration)) {
          return _module.TdiAttemptResult.create_TdiAttemptResult(_module.TdiLaunchOutcome.create_TdiSpawn(_3_p), _dafny.ONE, false);
        } else {
          return _module.TdiAttemptResult.create_TdiAttemptResult(_module.TdiLaunchOutcome.create_TdiRefuse(_dafny.Seq.UnicodeFromString("context_superseded")), _dafny.ZERO, false);
        }
      }
    };
    static TdiReadiness(res, p, currentGeneration, observed) {
      let _source0 = res;
      {
        if (_source0.is_TdiUnavailable) {
          return _module.TdiReadinessVerdict.create_TdiKnownUnavailable();
        }
      }
      {
        if ((observed) && (((p).dtor_generation).isEqualTo(currentGeneration))) {
          return _module.TdiReadinessVerdict.create_TdiReady();
        } else {
          return _module.TdiReadinessVerdict.create_TdiUnknown();
        }
      }
    };
    static TdiReceiptPromotes(receiptContext, consumerContext) {
      return _dafny.areEqual(receiptContext, consumerContext);
    };
    static TdiJoined(s) {
      let _0___accumulator = _dafny.Seq.of();
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((s).length)).isEqualTo(_dafny.ZERO)) {
          return _dafny.Seq.Concat(_0___accumulator, _dafny.Seq.UnicodeFromString(""));
        } else if ((new BigNumber((s).length)).isEqualTo(_dafny.ONE)) {
          return _dafny.Seq.Concat(_0___accumulator, (s)[_dafny.ZERO]);
        } else {
          _0___accumulator = _dafny.Seq.Concat(_0___accumulator, _dafny.Seq.Concat((s)[_dafny.ZERO], _dafny.Seq.UnicodeFromString(":")));
          let _in0 = (s).slice(_dafny.ONE);
          s = _in0;
          continue TAIL_CALL_START;
        }
      }
    };
    static TdiBase(allowList, baseline) {
      return function () {
        let _coll0 = new _dafny.Map();
        for (const _compr_0 of ((baseline).Keys).Elements) {
          let _0_k = _compr_0;
          if (((((baseline).Keys).contains(_0_k)) && ((allowList).contains(_0_k))) && (!_dafny.areEqual(_0_k, _module.__default.TdiPathKey))) {
            _coll0.push([_0_k,(baseline).get(_0_k)]);
          }
        }
        return _coll0;
      }();
    };
    static TdiMaterialize(allowList, baseline, ambient, projection) {
      let _0_base = _module.__default.TdiBase(allowList, baseline);
      let _source0 = projection;
      {
        if (_source0.is_TdiUnprojected) {
          if (((allowList).contains(_module.__default.TdiPathKey)) && ((ambient).contains(_module.__default.TdiPathKey))) {
            return (_0_base).update(_module.__default.TdiPathKey, (ambient).get(_module.__default.TdiPathKey));
          } else {
            return _0_base;
          }
        }
      }
      {
        let _1_entries = (_source0).entries;
        return (_0_base).update(_module.__default.TdiPathKey, _module.__default.TdiJoined(_1_entries));
      }
    };
    static TdiMaterializeWrongOrder(allowList, baseline, ambient, projection) {
      let _0_out = function () {
        let _coll0 = new _dafny.Map();
        for (const _compr_0 of ((baseline).Keys).Elements) {
          let _1_k = _compr_0;
          if ((((baseline).Keys).contains(_1_k)) && ((allowList).contains(_1_k))) {
            _coll0.push([_1_k,(baseline).get(_1_k)]);
          }
        }
        return _coll0;
      }();
      let _2_out1 = (_0_out).update(_module.__default.TdiPathKey, _module.__default.TdiJoined(projection));
      if (((allowList).contains(_module.__default.TdiPathKey)) && ((ambient).contains(_module.__default.TdiPathKey))) {
        return (_2_out1).update(_module.__default.TdiPathKey, (ambient).get(_module.__default.TdiPathKey));
      } else {
        return _2_out1;
      }
    };
    static TdiGrantsBefore(g) {
      return g;
    };
    static TdiGrantsAfter(g, res) {
      return g;
    };
    static TdiIdentityOk(ident, d, r) {
      return (_dafny.areEqual((r).dtor_expectedVersion, _dafny.Seq.UnicodeFromString(""))) || (((ident).contains(_dafny.Tuple.of(d, (r).dtor_tool))) && (_dafny.areEqual((ident).get(_dafny.Tuple.of(d, (r).dtor_tool)), (r).dtor_expectedVersion)));
    };
    static TdiAllIdentitiesOk(ident, m, r) {
      return _dafny.Quantifier((m).Elements, true, function (_forall_var_0) {
        let _0_d = _forall_var_0;
        return !((m).contains(_0_d)) || (_module.__default.TdiIdentityOk(ident, _0_d, r));
      });
    };
    static TdiNames(reqs) {
      let _0___accumulator = _dafny.Seq.of();
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((reqs).length)).isEqualTo(_dafny.ZERO)) {
          return _dafny.Seq.Concat(_0___accumulator, _dafny.Seq.of());
        } else {
          _0___accumulator = _dafny.Seq.Concat(_0___accumulator, _dafny.Seq.of(((reqs)[_dafny.ZERO]).dtor_tool));
          let _in0 = (reqs).slice(_dafny.ONE);
          reqs = _in0;
          continue TAIL_CALL_START;
        }
      }
    };
    static TdiIdentitiesMatch(ident, dirs, available, reqs, i) {
      let _pat_let_tv0 = dirs;
      let _pat_let_tv1 = available;
      let _pat_let_tv2 = ident;
      let _pat_let_tv3 = ident;
      let _pat_let_tv4 = dirs;
      let _pat_let_tv5 = available;
      let _pat_let_tv6 = reqs;
      let _pat_let_tv7 = i;
      return ((i).isEqualTo(new BigNumber((reqs).length))) || (function (_pat_let0_0) {
        return function (_0_t) {
          return function (_pat_let1_0) {
            return function (_1_m) {
              return (_module.__default.TdiAllIdentitiesOk(_pat_let_tv2, _1_m, _0_t)) && (_module.__default.TdiIdentitiesMatch(_pat_let_tv3, _pat_let_tv4, _pat_let_tv5, _pat_let_tv6, (_pat_let_tv7).plus(_dafny.ONE)));
            }(_pat_let1_0);
          }(_module.__default.Matches(_pat_let_tv0, _pat_let_tv1, (_0_t).dtor_tool));
        }(_pat_let0_0);
      }((reqs)[i]));
    };
    static TdiResolveC1(dirs, available, ident, reqs) {
      if ((new BigNumber((reqs).length)).isEqualTo(_dafny.ZERO)) {
        return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("toolchain_required_inventory_empty"));
      } else if ((new BigNumber((dirs).length)).isEqualTo(_dafny.ZERO)) {
        return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("toolchain_projection_empty"));
      } else {
        let _source0 = _module.__default.TdiResolve(dirs, available, _module.__default.TdiNames(reqs), _dafny.ZERO);
        {
          if (_source0.is_TdiUnavailable) {
            let _0_reason = (_source0).reason;
            return _module.TdiOutcome.create_TdiUnavailable(_0_reason);
          }
        }
        {
          let _1_b = (_source0).bindingId;
          let _2_p = (_source0).projection;
          if (_module.__default.TdiIdentitiesMatch(ident, dirs, available, reqs, _dafny.ZERO)) {
            return _module.TdiOutcome.create_TdiResolved(_1_b, _2_p);
          } else {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_identity_mismatch"));
          }
        }
      }
    };
    static TdiCompose(sel, available, ident) {
      let _source0 = sel;
      {
        if (_source0.is_TdiNoSelection) {
          return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("not_configured"));
        }
      }
      {
        let _0_dirs = (_source0).dirs;
        let _1_reqs = (_source0).reqs;
        return _module.__default.TdiResolveC1(_0_dirs, available, ident, _1_reqs);
      }
    };
    static TdiReusable(b, currentRevision, currentSignatures) {
      return (_dafny.areEqual((b).dtor_revision, currentRevision)) && (_dafny.areEqual((b).dtor_signatures, currentSignatures));
    };
    static TdiReadinessC1(res, p, currentGeneration, observed, b, currentRevision, currentSignatures) {
      if (_module.__default.TdiIsUnavailable(res)) {
        return _module.TdiReadinessVerdict.create_TdiKnownUnavailable();
      } else if (((observed) && (((p).dtor_generation).isEqualTo(currentGeneration))) && (_module.__default.TdiReusable(b, currentRevision, currentSignatures))) {
        return _module.TdiReadinessVerdict.create_TdiReady();
      } else {
        return _module.TdiReadinessVerdict.create_TdiUnknown();
      }
    };
    static TdiParity(host, managed) {
      return (((host).dtor_available) && ((managed).dtor_available)) && (_dafny.areEqual((host).dtor_identity, (managed).dtor_identity));
    };
    static TdiSandboxModeAfter(mode, res) {
      return mode;
    };
    static TdiProjectionAccepted(f) {
      return ((((((f).dtor_canonical) && ((f).dtor_nonEmpty)) && ((f).dtor_separatorFree)) && ((f).dtor_absolute)) && ((f).dtor_noAlias)) && ((f).dtor_trusted);
    };
    static TdiComposeOrigin(o, available, ident) {
      let _source0 = o;
      {
        if (_source0.is_TdiOriginConfigured) {
          let _0_dirs = (_source0).dirs;
          let _1_reqs = (_source0).reqs;
          let _2_revision = (_source0).revision;
          return _module.__default.TdiResolveC1(_0_dirs, available, ident, _1_reqs);
        }
      }
      {
        if (_source0.is_TdiOriginUnconfigured) {
          return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("not_configured"));
        }
      }
      {
        let _3_reason = (_source0).reason;
        let _4_revision = (_source0).revision;
        return _module.__default.TdiResolveC1(_dafny.Seq.of(), available, ident, _dafny.Seq.of());
      }
    };
    static TdiReceiptAcceptedC3(r, currentBinding, currentRevision, currentObservedIdentity) {
      return ((_dafny.areEqual((r).dtor_binding, currentBinding)) && (_dafny.areEqual((r).dtor_revision, currentRevision))) && (_dafny.areEqual((r).dtor_observedIdentity, currentObservedIdentity));
    };
    static TdiCountMatches(dirs, available, tool) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((dirs).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          _0___accumulator = (_0___accumulator).plus((((available).contains(_dafny.Tuple.of((dirs)[_dafny.ZERO], tool))) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = (dirs).slice(_dafny.ONE);
          let _in1 = available;
          let _in2 = tool;
          dirs = _in0;
          available = _in1;
          tool = _in2;
          continue TAIL_CALL_START;
        }
      }
    };
    static TdiFirstMatch(dirs, available, tool) {
      TAIL_CALL_START: while (true) {
        if ((available).contains(_dafny.Tuple.of((dirs)[_dafny.ZERO], tool))) {
          return (dirs)[_dafny.ZERO];
        } else {
          let _in0 = (dirs).slice(_dafny.ONE);
          let _in1 = available;
          let _in2 = tool;
          dirs = _in0;
          available = _in1;
          tool = _in2;
          continue TAIL_CALL_START;
        }
      }
    };
    static TdiObservedFact(m, d, t) {
      if ((m).contains(_dafny.Tuple.of(d, t))) {
        return (m).get(_dafny.Tuple.of(d, t));
      } else {
        return _dafny.Seq.UnicodeFromString("");
      }
    };
    static TdiResolveC3(dirs, available, content, version, reqs, i) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((reqs).length)).isEqualTo(_dafny.ZERO)) {
          return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("toolchain_required_inventory_empty"));
        } else if ((new BigNumber((dirs).length)).isEqualTo(_dafny.ZERO)) {
          return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("toolchain_projection_empty"));
        } else if ((new BigNumber((reqs).length)).isLessThanOrEqualTo(i)) {
          return _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString("tb"), dirs);
        } else {
          let _0_r = (reqs)[i];
          let _1_n = _module.__default.TdiCountMatches(dirs, available, (_0_r).dtor_tool);
          if ((_1_n).isEqualTo(_dafny.ZERO)) {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_missing"));
          } else if ((_dafny.ONE).isLessThan(_1_n)) {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_ambiguous"));
          } else if ((_dafny.areEqual((_0_r).dtor_expectedVersion, _dafny.Seq.UnicodeFromString(""))) || (_dafny.areEqual((_0_r).dtor_expectedIdentity, _dafny.Seq.UnicodeFromString("")))) {
            return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_requirement_unpinned"));
          } else {
            let _2_d = _module.__default.TdiFirstMatch(dirs, available, (_0_r).dtor_tool);
            if (!_dafny.areEqual(_module.__default.TdiObservedFact(content, _2_d, (_0_r).dtor_tool), (_0_r).dtor_expectedIdentity)) {
              return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_content_mismatch"));
            } else if (!_dafny.areEqual(_module.__default.TdiObservedFact(version, _2_d, (_0_r).dtor_tool), (_0_r).dtor_expectedVersion)) {
              return _module.TdiOutcome.create_TdiUnavailable(_dafny.Seq.UnicodeFromString("tool_identity_mismatch"));
            } else {
              let _in0 = dirs;
              let _in1 = available;
              let _in2 = content;
              let _in3 = version;
              let _in4 = reqs;
              let _in5 = (i).plus(_dafny.ONE);
              dirs = _in0;
              available = _in1;
              content = _in2;
              version = _in3;
              reqs = _in4;
              i = _in5;
              continue TAIL_CALL_START;
            }
          }
        }
      }
    };
    static TdiWellFormed(st) {
      return (!(((st).dtor_binding).isEqualTo(_dafny.ZERO)) || (_dafny.areEqual((st).dtor_identity, _dafny.Seq.UnicodeFromString("")))) && (((st).dtor_binding).isLessThanOrEqualTo((st).dtor_nextId));
    };
    static TdiEffBindingId(e) {
      let _source0 = e;
      {
        if (_source0.is_TdiEffResolved) {
          let _0_b = (_source0).binding;
          return _0_b;
        }
      }
      {
        return _dafny.ZERO;
      }
    };
    static TdiObserveEffective(st, obs) {
      let _source0 = obs;
      {
        if (_source0.is_TdiAuthUnavailable) {
          let _0_reason = (_source0).reason;
          return _dafny.Tuple.of(_module.TdiEffState.create_TdiEffState(_dafny.Seq.UnicodeFromString(""), _dafny.ZERO, (st).dtor_nextId), _module.TdiEffectiveBinding.create_TdiEffUnavailable(_0_reason));
        }
      }
      {
        let _1_identity = (_source0).identity;
        if ((_dafny.areEqual((st).dtor_identity, _1_identity)) && (!((st).dtor_binding).isEqualTo(_dafny.ZERO))) {
          return _dafny.Tuple.of(st, _module.TdiEffectiveBinding.create_TdiEffResolved((st).dtor_binding, _1_identity));
        } else {
          let _2_b = ((st).dtor_nextId).plus(_dafny.ONE);
          return _dafny.Tuple.of(_module.TdiEffState.create_TdiEffState(_1_identity, _2_b, _2_b), _module.TdiEffectiveBinding.create_TdiEffResolved(_2_b, _1_identity));
        }
      }
    };
    static TdiStepState(st, obs) {
      return (_module.__default.TdiObserveEffective(st, obs))[0];
    };
    static TdiStepBinding(st, obs) {
      return (_module.__default.TdiObserveEffective(st, obs))[1];
    };
    static TdiRecoverState(st, identity, reason) {
      return _module.__default.TdiStepState(_module.__default.TdiStepState(st, _module.TdiAuthObs.create_TdiAuthUnavailable(reason)), _module.TdiAuthObs.create_TdiAuthResolved(identity));
    };
    static TdiRecoverBinding(st, identity, reason) {
      return _module.__default.TdiStepBinding(_module.__default.TdiStepState(st, _module.TdiAuthObs.create_TdiAuthUnavailable(reason)), _module.TdiAuthObs.create_TdiAuthResolved(identity));
    };
    static TdiReceiptAcceptedC4(r, currentBinding, currentRevision, currentObservedIdentity) {
      return ((((r).dtor_binding).isEqualTo(currentBinding)) && (_dafny.areEqual((r).dtor_revision, currentRevision))) && (_dafny.areEqual((r).dtor_observedIdentity, currentObservedIdentity));
    };
    static TdiGrantsAfterC4(g, e) {
      return g;
    };
    static get TdiPathKey() {
      return _dafny.Seq.UnicodeFromString("PATH");
    };
  };

  $module.TdiOutcome = class TdiOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiResolved(bindingId, projection) {
      let $dt = new TdiOutcome(0);
      $dt.bindingId = bindingId;
      $dt.projection = projection;
      return $dt;
    }
    static create_TdiUnavailable(reason) {
      let $dt = new TdiOutcome(1);
      $dt.reason = reason;
      return $dt;
    }
    get is_TdiResolved() { return this.$tag === 0; }
    get is_TdiUnavailable() { return this.$tag === 1; }
    get dtor_bindingId() { return this.bindingId; }
    get dtor_projection() { return this.projection; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "TdiOutcome.TdiResolved" + "(" + this.bindingId.toVerbatimString(true) + ", " + _dafny.toString(this.projection) + ")";
      } else if (this.$tag === 1) {
        return "TdiOutcome.TdiUnavailable" + "(" + this.reason.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.bindingId, other.bindingId) && _dafny.areEqual(this.projection, other.projection);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.reason, other.reason);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiOutcome.create_TdiResolved(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiOutcome.Default();
        }
      };
    }
  }

  $module.TdiPrepared = class TdiPrepared {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiPrepared(envPath, cwd, bindingId, generation) {
      let $dt = new TdiPrepared(0);
      $dt.envPath = envPath;
      $dt.cwd = cwd;
      $dt.bindingId = bindingId;
      $dt.generation = generation;
      return $dt;
    }
    get is_TdiPrepared() { return this.$tag === 0; }
    get dtor_envPath() { return this.envPath; }
    get dtor_cwd() { return this.cwd; }
    get dtor_bindingId() { return this.bindingId; }
    get dtor_generation() { return this.generation; }
    toString() {
      if (this.$tag === 0) {
        return "TdiPrepared.TdiPrepared" + "(" + _dafny.toString(this.envPath) + ", " + this.cwd.toVerbatimString(true) + ", " + this.bindingId.toVerbatimString(true) + ", " + _dafny.toString(this.generation) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.envPath, other.envPath) && _dafny.areEqual(this.cwd, other.cwd) && _dafny.areEqual(this.bindingId, other.bindingId) && _dafny.areEqual(this.generation, other.generation);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiPrepared.create_TdiPrepared(_dafny.Seq.of(), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""), _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiPrepared.Default();
        }
      };
    }
  }

  $module.TdiLaunchOutcome = class TdiLaunchOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiSpawn(prepared) {
      let $dt = new TdiLaunchOutcome(0);
      $dt.prepared = prepared;
      return $dt;
    }
    static create_TdiRefuse(reason) {
      let $dt = new TdiLaunchOutcome(1);
      $dt.reason = reason;
      return $dt;
    }
    get is_TdiSpawn() { return this.$tag === 0; }
    get is_TdiRefuse() { return this.$tag === 1; }
    get dtor_prepared() { return this.prepared; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "TdiLaunchOutcome.TdiSpawn" + "(" + _dafny.toString(this.prepared) + ")";
      } else if (this.$tag === 1) {
        return "TdiLaunchOutcome.TdiRefuse" + "(" + this.reason.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.prepared, other.prepared);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.reason, other.reason);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiLaunchOutcome.create_TdiSpawn(_module.TdiPrepared.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiLaunchOutcome.Default();
        }
      };
    }
  }

  $module.TdiAttemptResult = class TdiAttemptResult {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiAttemptResult(outcome, spawns, fallback) {
      let $dt = new TdiAttemptResult(0);
      $dt.outcome = outcome;
      $dt.spawns = spawns;
      $dt.fallback = fallback;
      return $dt;
    }
    get is_TdiAttemptResult() { return this.$tag === 0; }
    get dtor_outcome() { return this.outcome; }
    get dtor_spawns() { return this.spawns; }
    get dtor_fallback() { return this.fallback; }
    toString() {
      if (this.$tag === 0) {
        return "TdiAttemptResult.TdiAttemptResult" + "(" + _dafny.toString(this.outcome) + ", " + _dafny.toString(this.spawns) + ", " + _dafny.toString(this.fallback) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.outcome, other.outcome) && _dafny.areEqual(this.spawns, other.spawns) && this.fallback === other.fallback;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiAttemptResult.create_TdiAttemptResult(_module.TdiLaunchOutcome.Default(), _dafny.ZERO, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiAttemptResult.Default();
        }
      };
    }
  }

  $module.TdiReadinessVerdict = class TdiReadinessVerdict {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiReady() {
      let $dt = new TdiReadinessVerdict(0);
      return $dt;
    }
    static create_TdiUnknown() {
      let $dt = new TdiReadinessVerdict(1);
      return $dt;
    }
    static create_TdiKnownUnavailable() {
      let $dt = new TdiReadinessVerdict(2);
      return $dt;
    }
    get is_TdiReady() { return this.$tag === 0; }
    get is_TdiUnknown() { return this.$tag === 1; }
    get is_TdiKnownUnavailable() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield TdiReadinessVerdict.create_TdiReady();
      yield TdiReadinessVerdict.create_TdiUnknown();
      yield TdiReadinessVerdict.create_TdiKnownUnavailable();
    }
    toString() {
      if (this.$tag === 0) {
        return "TdiReadinessVerdict.TdiReady";
      } else if (this.$tag === 1) {
        return "TdiReadinessVerdict.TdiUnknown";
      } else if (this.$tag === 2) {
        return "TdiReadinessVerdict.TdiKnownUnavailable";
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
      return _module.TdiReadinessVerdict.create_TdiReady();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiReadinessVerdict.Default();
        }
      };
    }
  }

  $module.TdiProjection = class TdiProjection {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiUnprojected() {
      let $dt = new TdiProjection(0);
      return $dt;
    }
    static create_TdiProjected(entries) {
      let $dt = new TdiProjection(1);
      $dt.entries = entries;
      return $dt;
    }
    get is_TdiUnprojected() { return this.$tag === 0; }
    get is_TdiProjected() { return this.$tag === 1; }
    get dtor_entries() { return this.entries; }
    toString() {
      if (this.$tag === 0) {
        return "TdiProjection.TdiUnprojected";
      } else if (this.$tag === 1) {
        return "TdiProjection.TdiProjected" + "(" + _dafny.toString(this.entries) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.entries, other.entries);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiProjection.create_TdiUnprojected();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiProjection.Default();
        }
      };
    }
  }

  $module.TdiReq = class TdiReq {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiReq(tool, expectedVersion) {
      let $dt = new TdiReq(0);
      $dt.tool = tool;
      $dt.expectedVersion = expectedVersion;
      return $dt;
    }
    get is_TdiReq() { return this.$tag === 0; }
    get dtor_tool() { return this.tool; }
    get dtor_expectedVersion() { return this.expectedVersion; }
    toString() {
      if (this.$tag === 0) {
        return "TdiReq.TdiReq" + "(" + this.tool.toVerbatimString(true) + ", " + this.expectedVersion.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.tool, other.tool) && _dafny.areEqual(this.expectedVersion, other.expectedVersion);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiReq.create_TdiReq(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiReq.Default();
        }
      };
    }
  }

  $module.TdiSelection = class TdiSelection {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiNoSelection() {
      let $dt = new TdiSelection(0);
      return $dt;
    }
    static create_TdiSelected(dirs, reqs) {
      let $dt = new TdiSelection(1);
      $dt.dirs = dirs;
      $dt.reqs = reqs;
      return $dt;
    }
    get is_TdiNoSelection() { return this.$tag === 0; }
    get is_TdiSelected() { return this.$tag === 1; }
    get dtor_dirs() { return this.dirs; }
    get dtor_reqs() { return this.reqs; }
    toString() {
      if (this.$tag === 0) {
        return "TdiSelection.TdiNoSelection";
      } else if (this.$tag === 1) {
        return "TdiSelection.TdiSelected" + "(" + _dafny.toString(this.dirs) + ", " + _dafny.toString(this.reqs) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.dirs, other.dirs) && _dafny.areEqual(this.reqs, other.reqs);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiSelection.create_TdiNoSelection();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiSelection.Default();
        }
      };
    }
  }

  $module.TdiBound = class TdiBound {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiBound(revision, signatures) {
      let $dt = new TdiBound(0);
      $dt.revision = revision;
      $dt.signatures = signatures;
      return $dt;
    }
    get is_TdiBound() { return this.$tag === 0; }
    get dtor_revision() { return this.revision; }
    get dtor_signatures() { return this.signatures; }
    toString() {
      if (this.$tag === 0) {
        return "TdiBound.TdiBound" + "(" + this.revision.toVerbatimString(true) + ", " + _dafny.toString(this.signatures) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.revision, other.revision) && _dafny.areEqual(this.signatures, other.signatures);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiBound.create_TdiBound(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiBound.Default();
        }
      };
    }
  }

  $module.TdiRoute = class TdiRoute {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiRoute(available, identity) {
      let $dt = new TdiRoute(0);
      $dt.available = available;
      $dt.identity = identity;
      return $dt;
    }
    get is_TdiRoute() { return this.$tag === 0; }
    get dtor_available() { return this.available; }
    get dtor_identity() { return this.identity; }
    toString() {
      if (this.$tag === 0) {
        return "TdiRoute.TdiRoute" + "(" + _dafny.toString(this.available) + ", " + this.identity.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.available === other.available && _dafny.areEqual(this.identity, other.identity);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiRoute.create_TdiRoute(false, _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiRoute.Default();
        }
      };
    }
  }

  $module.TdiProjFacts = class TdiProjFacts {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiProjFacts(canonical, nonEmpty, separatorFree, absolute, noAlias, trusted) {
      let $dt = new TdiProjFacts(0);
      $dt.canonical = canonical;
      $dt.nonEmpty = nonEmpty;
      $dt.separatorFree = separatorFree;
      $dt.absolute = absolute;
      $dt.noAlias = noAlias;
      $dt.trusted = trusted;
      return $dt;
    }
    get is_TdiProjFacts() { return this.$tag === 0; }
    get dtor_canonical() { return this.canonical; }
    get dtor_nonEmpty() { return this.nonEmpty; }
    get dtor_separatorFree() { return this.separatorFree; }
    get dtor_absolute() { return this.absolute; }
    get dtor_noAlias() { return this.noAlias; }
    get dtor_trusted() { return this.trusted; }
    toString() {
      if (this.$tag === 0) {
        return "TdiProjFacts.TdiProjFacts" + "(" + _dafny.toString(this.canonical) + ", " + _dafny.toString(this.nonEmpty) + ", " + _dafny.toString(this.separatorFree) + ", " + _dafny.toString(this.absolute) + ", " + _dafny.toString(this.noAlias) + ", " + _dafny.toString(this.trusted) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.canonical === other.canonical && this.nonEmpty === other.nonEmpty && this.separatorFree === other.separatorFree && this.absolute === other.absolute && this.noAlias === other.noAlias && this.trusted === other.trusted;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiProjFacts.create_TdiProjFacts(false, false, false, false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiProjFacts.Default();
        }
      };
    }
  }

  $module.TdiOrigin = class TdiOrigin {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiOriginConfigured(dirs, reqs, revision) {
      let $dt = new TdiOrigin(0);
      $dt.dirs = dirs;
      $dt.reqs = reqs;
      $dt.revision = revision;
      return $dt;
    }
    static create_TdiOriginUnconfigured() {
      let $dt = new TdiOrigin(1);
      return $dt;
    }
    static create_TdiOriginInvalid(reason, revision) {
      let $dt = new TdiOrigin(2);
      $dt.reason = reason;
      $dt.revision = revision;
      return $dt;
    }
    get is_TdiOriginConfigured() { return this.$tag === 0; }
    get is_TdiOriginUnconfigured() { return this.$tag === 1; }
    get is_TdiOriginInvalid() { return this.$tag === 2; }
    get dtor_dirs() { return this.dirs; }
    get dtor_reqs() { return this.reqs; }
    get dtor_revision() { return this.revision; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "TdiOrigin.TdiOriginConfigured" + "(" + _dafny.toString(this.dirs) + ", " + _dafny.toString(this.reqs) + ", " + this.revision.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "TdiOrigin.TdiOriginUnconfigured";
      } else if (this.$tag === 2) {
        return "TdiOrigin.TdiOriginInvalid" + "(" + this.reason.toVerbatimString(true) + ", " + this.revision.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.dirs, other.dirs) && _dafny.areEqual(this.reqs, other.reqs) && _dafny.areEqual(this.revision, other.revision);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.reason, other.reason) && _dafny.areEqual(this.revision, other.revision);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiOrigin.create_TdiOriginConfigured(_dafny.Seq.of(), _dafny.Seq.of(), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiOrigin.Default();
        }
      };
    }
  }

  $module.TdiReceiptC3 = class TdiReceiptC3 {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiReceiptC3(binding, revision, observedIdentity) {
      let $dt = new TdiReceiptC3(0);
      $dt.binding = binding;
      $dt.revision = revision;
      $dt.observedIdentity = observedIdentity;
      return $dt;
    }
    get is_TdiReceiptC3() { return this.$tag === 0; }
    get dtor_binding() { return this.binding; }
    get dtor_revision() { return this.revision; }
    get dtor_observedIdentity() { return this.observedIdentity; }
    toString() {
      if (this.$tag === 0) {
        return "TdiReceiptC3.TdiReceiptC3" + "(" + this.binding.toVerbatimString(true) + ", " + this.revision.toVerbatimString(true) + ", " + this.observedIdentity.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.binding, other.binding) && _dafny.areEqual(this.revision, other.revision) && _dafny.areEqual(this.observedIdentity, other.observedIdentity);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiReceiptC3.create_TdiReceiptC3(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiReceiptC3.Default();
        }
      };
    }
  }

  $module.TdiReqC3 = class TdiReqC3 {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiReqC3(tool, expectedVersion, expectedIdentity) {
      let $dt = new TdiReqC3(0);
      $dt.tool = tool;
      $dt.expectedVersion = expectedVersion;
      $dt.expectedIdentity = expectedIdentity;
      return $dt;
    }
    get is_TdiReqC3() { return this.$tag === 0; }
    get dtor_tool() { return this.tool; }
    get dtor_expectedVersion() { return this.expectedVersion; }
    get dtor_expectedIdentity() { return this.expectedIdentity; }
    toString() {
      if (this.$tag === 0) {
        return "TdiReqC3.TdiReqC3" + "(" + this.tool.toVerbatimString(true) + ", " + this.expectedVersion.toVerbatimString(true) + ", " + this.expectedIdentity.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.tool, other.tool) && _dafny.areEqual(this.expectedVersion, other.expectedVersion) && _dafny.areEqual(this.expectedIdentity, other.expectedIdentity);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiReqC3.create_TdiReqC3(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiReqC3.Default();
        }
      };
    }
  }

  $module.TdiAuthObs = class TdiAuthObs {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiAuthResolved(identity) {
      let $dt = new TdiAuthObs(0);
      $dt.identity = identity;
      return $dt;
    }
    static create_TdiAuthUnavailable(reason) {
      let $dt = new TdiAuthObs(1);
      $dt.reason = reason;
      return $dt;
    }
    get is_TdiAuthResolved() { return this.$tag === 0; }
    get is_TdiAuthUnavailable() { return this.$tag === 1; }
    get dtor_identity() { return this.identity; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "TdiAuthObs.TdiAuthResolved" + "(" + this.identity.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "TdiAuthObs.TdiAuthUnavailable" + "(" + this.reason.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.identity, other.identity);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.reason, other.reason);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiAuthObs.create_TdiAuthResolved(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiAuthObs.Default();
        }
      };
    }
  }

  $module.TdiEffState = class TdiEffState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiEffState(identity, binding, nextId) {
      let $dt = new TdiEffState(0);
      $dt.identity = identity;
      $dt.binding = binding;
      $dt.nextId = nextId;
      return $dt;
    }
    get is_TdiEffState() { return this.$tag === 0; }
    get dtor_identity() { return this.identity; }
    get dtor_binding() { return this.binding; }
    get dtor_nextId() { return this.nextId; }
    toString() {
      if (this.$tag === 0) {
        return "TdiEffState.TdiEffState" + "(" + this.identity.toVerbatimString(true) + ", " + _dafny.toString(this.binding) + ", " + _dafny.toString(this.nextId) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.identity, other.identity) && _dafny.areEqual(this.binding, other.binding) && _dafny.areEqual(this.nextId, other.nextId);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiEffState.create_TdiEffState(_dafny.Seq.UnicodeFromString(""), _dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiEffState.Default();
        }
      };
    }
  }

  $module.TdiEffectiveBinding = class TdiEffectiveBinding {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiEffResolved(binding, identity) {
      let $dt = new TdiEffectiveBinding(0);
      $dt.binding = binding;
      $dt.identity = identity;
      return $dt;
    }
    static create_TdiEffUnavailable(reason) {
      let $dt = new TdiEffectiveBinding(1);
      $dt.reason = reason;
      return $dt;
    }
    get is_TdiEffResolved() { return this.$tag === 0; }
    get is_TdiEffUnavailable() { return this.$tag === 1; }
    get dtor_binding() { return this.binding; }
    get dtor_identity() { return this.identity; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "TdiEffectiveBinding.TdiEffResolved" + "(" + _dafny.toString(this.binding) + ", " + this.identity.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "TdiEffectiveBinding.TdiEffUnavailable" + "(" + this.reason.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.binding, other.binding) && _dafny.areEqual(this.identity, other.identity);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.reason, other.reason);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiEffectiveBinding.create_TdiEffResolved(_dafny.ZERO, _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiEffectiveBinding.Default();
        }
      };
    }
  }

  $module.TdiReceiptC4 = class TdiReceiptC4 {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TdiReceiptC4(binding, revision, observedIdentity) {
      let $dt = new TdiReceiptC4(0);
      $dt.binding = binding;
      $dt.revision = revision;
      $dt.observedIdentity = observedIdentity;
      return $dt;
    }
    get is_TdiReceiptC4() { return this.$tag === 0; }
    get dtor_binding() { return this.binding; }
    get dtor_revision() { return this.revision; }
    get dtor_observedIdentity() { return this.observedIdentity; }
    toString() {
      if (this.$tag === 0) {
        return "TdiReceiptC4.TdiReceiptC4" + "(" + _dafny.toString(this.binding) + ", " + this.revision.toVerbatimString(true) + ", " + this.observedIdentity.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.binding, other.binding) && _dafny.areEqual(this.revision, other.revision) && _dafny.areEqual(this.observedIdentity, other.observedIdentity);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TdiReceiptC4.create_TdiReceiptC4(_dafny.ZERO, _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TdiReceiptC4.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
