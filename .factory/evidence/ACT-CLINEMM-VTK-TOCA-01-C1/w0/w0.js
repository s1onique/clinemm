// Dafny program w0.dfy compiled into JavaScript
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
    static FillReceipts(st, k) {
      TAIL_CALL_START: while (true) {
        if ((k).isEqualTo(_dafny.ZERO)) {
          return st;
        } else {
          let _in0 = _module.__default.Next(st, _module.Event.create_RecordReceipt((k).minus(_dafny.ONE)));
          let _in1 = (k).minus(_dafny.ONE);
          st = _in0;
          k = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static Row(id, st) {
      process.stdout.write((id).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|safe=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.Safety(st)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|gen=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_gen));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|owner=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_owner));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|phase=")).toVerbatimString(false));
      process.stdout.write((((_dafny.areEqual((st).dtor_phase, _module.Phase.create_Idle())) ? (_dafny.Seq.UnicodeFromString("Idle")) : (((_dafny.areEqual((st).dtor_phase, _module.Phase.create_Streaming())) ? (_dafny.Seq.UnicodeFromString("Streaming")) : (_dafny.Seq.UnicodeFromString("Stalled")))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|writer=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_writer));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|activeRun=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_activeRun));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|pendingPrompt=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_pendingPrompt));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|schedCont=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_scheduledContinuation));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|runningBg=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_runningBackgroundJob));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|holds=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber((_module.__default.HoldReasons(st)).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|held=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_held).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasHeld10=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_held).contains(new BigNumber(10))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasHeld20=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_held).contains(new BigNumber(20))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|observed=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_observed).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasObs10=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_observed).contains(new BigNumber(10))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|settlements=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_settlements));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|publishes=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_publishes));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasKey7=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_publishedKeys).contains(new BigNumber(7))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasKey1=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_publishedKeys).contains(_dafny.ONE)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasKey2=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_publishedKeys).contains(new BigNumber(2))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|epoch=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_epoch));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|episode=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_episodeConsumed));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|total=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_totalConsumed));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|authorized=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_authorized));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|completed=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_completed));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|commits=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((st).dtor_commits));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|containment=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_containment).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasCont20=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_containment).contains(new BigNumber(20))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|reservations=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_reservations).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasRes1=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_reservations).contains(_dafny.ONE)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|unretained=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_unretained).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasUnr501=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_unretained).contains(new BigNumber(501))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|refused=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_refused).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|hasRef501=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(((st).dtor_refused).contains(new BigNumber(501))));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|receipts=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_receipts).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|secondary=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_secondary).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|deferrals=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((st).dtor_deferrals).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static Main(__noArgsParameter) {
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R01a-sameowner-successor-phasewrite"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_Admit(_dafny.ONE), _module.Event.create_PhaseWrite(new BigNumber(7), _dafny.ONE, _module.Phase.create_Stalled()))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R01b-stale-sameowner-runend"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_Admit(_dafny.ONE), _module.Event.create_RunEnd(_dafny.ONE))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02a-snapshot-then-handoff"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_SnapshotObserve(_dafny.ONE, new BigNumber(10), new BigNumber(3)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02b-handoff-no-snapshot"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02c-duplicate-handoff"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_SnapshotObserve(_dafny.ONE, new BigNumber(10), new BigNumber(3)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02d-mismatched-inv-handoff"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_SnapshotObserve(_dafny.ONE, new BigNumber(10), new BigNumber(3)), _module.Event.create_CommitHandoff(new BigNumber(4), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02e-foreign-snapshot"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_SnapshotObserve(new BigNumber(2), new BigNumber(10), new BigNumber(3)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R02f-label-only-handoff-settles"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_SnapshotObserve(_dafny.ONE, new BigNumber(10), new BigNumber(3)), _module.Event.create_CommitHandoff(new BigNumber(3), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R03a-observe-while-contains"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(20)), _module.Event.create_RecordReceipt(new BigNumber(20)), _module.Event.create_ContainmentFail(new BigNumber(20)), _module.Event.create_Observe(_dafny.ONE, new BigNumber(20), new BigNumber(20)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R03b-complete-with-containment"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(20)), _module.Event.create_RecordReceipt(new BigNumber(20)), _module.Event.create_ContainmentFail(new BigNumber(20)), _module.Event.create_Observe(_dafny.ONE, new BigNumber(20), new BigNumber(20)), _module.Event.create_RunEnd(_dafny.ONE), _module.Event.create_Authorize(_dafny.ONE), _module.Event.create_Commit(_dafny.ONE, _dafny.ONE))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R04-self-asserted-owner-pgid-reconcile"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(20)), _module.Event.create_ContainmentFail(new BigNumber(20)), _module.Event.create_Reconcile(new BigNumber(20), new BigNumber(99), new BigNumber(99), new BigNumber(777), new BigNumber(777)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R05-global-owner-reassigns-debt"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_RecordReceipt(new BigNumber(10)), _module.Event.create_Admit(new BigNumber(2)), _module.Event.create_Observe(new BigNumber(2), new BigNumber(10), new BigNumber(10)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R06a-old-authorization-survives-admit"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RunEnd(_dafny.ONE), _module.Event.create_Authorize(_dafny.ONE), _module.Event.create_Admit(new BigNumber(2)), _module.Event.create_RunEnd(new BigNumber(2)), _module.Event.create_Commit(new BigNumber(2), new BigNumber(2)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R06b-global-completion-latch-blocks-new-scope"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RunEnd(_dafny.ONE), _module.Event.create_Authorize(_dafny.ONE), _module.Event.create_Commit(_dafny.ONE, _dafny.ONE), _module.Event.create_Admit(new BigNumber(2)), _module.Event.create_RunEnd(new BigNumber(2)), _module.Event.create_Authorize(new BigNumber(2)), _module.Event.create_Commit(new BigNumber(2), new BigNumber(2)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R07-holdfields-stay-false"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_RunEnd(_dafny.ONE), _module.Event.create_RecoveryInstruction(_dafny.ONE), _module.Event.create_Admit(new BigNumber(2)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R08a-two-keys-same-canonical-tuple"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_PublishIntervention(_dafny.ONE, _dafny.ONE, _dafny.ONE, _dafny.ZERO, _dafny.ONE), _module.Event.create_PublishIntervention(new BigNumber(2), _dafny.ONE, _dafny.ONE, _dafny.ZERO, _dafny.ONE))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R08b-repeated-key-new-episode-suppressed"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_PublishIntervention(new BigNumber(7), _dafny.ONE, _dafny.ONE, _dafny.ZERO, _dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_RecordReceipt(new BigNumber(10)), _module.Event.create_Observe(_dafny.ONE, new BigNumber(10), new BigNumber(10)), _module.Event.create_PublishIntervention(new BigNumber(7), _dafny.ONE, _dafny.ONE, _dafny.ONE, new BigNumber(2)))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R09a-recovery-on-empty-held"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RecoveryInstruction(_dafny.ONE))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R09b-absolute-exhaustion-crosses-new-run"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(10)), _module.Event.create_RecordReceipt(new BigNumber(10)), _module.Event.create_RecoveryInstruction(_dafny.ONE), _module.Event.create_RecoveryInstruction(_dafny.ONE), _module.Event.create_Observe(_dafny.ONE, new BigNumber(10), new BigNumber(10)), _module.Event.create_RegisterObligation(new BigNumber(11)), _module.Event.create_RecordReceipt(new BigNumber(11)), _module.Event.create_RecoveryInstruction(_dafny.ONE), _module.Event.create_RecoveryInstruction(_dafny.ONE), _module.Event.create_Observe(_dafny.ONE, new BigNumber(11), new BigNumber(11)), _module.Event.create_Admit(new BigNumber(2)), _module.Event.create_RecoveryInstruction(new BigNumber(2)))));
      let _0_fill;
      _0_fill = _module.__default.FillReceipts(_module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE))), new BigNumber(256));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10a-receipts-with-no-obligations"), _0_fill);
      let _1_both;
      _1_both = _module.__default.FillReceipts(_module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE))), new BigNumber(256));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10b-refused-under-pressure"), _module.__default.Next(_1_both, _module.Event.create_RecordReceipt(new BigNumber(501))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10c-redelivery-same-job"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(501)), _module.Event.create_Reserve(new BigNumber(9), true))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10d-bothfull-refused-then-observe-refused"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE), _module.Event.create_RegisterObligation(new BigNumber(501)))));
      let _2_both2;
      _2_both2 = _module.__default.FillReceipts(_module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE))), new BigNumber(256));
      let _3_refused1;
      _3_refused1 = _module.__default.Next(_2_both2, _module.Event.create_RecordReceipt(new BigNumber(501)));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10e-refused-501"), _3_refused1);
      let _4_redeliver;
      _4_redeliver = _module.__default.Next(_3_refused1, _module.Event.create_RecordReceipt(new BigNumber(501)));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10f-redeliver-501"), _4_redeliver);
      let _5_unr;
      _5_unr = _module.__default.Next(_3_refused1, _module.Event.create_RetainUnretained(new BigNumber(501)));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10g-unretained-501-after-refused"), _5_unr);
      let _6_reg501;
      _6_reg501 = _module.__default.Next(_3_refused1, _module.Event.create_RegisterObligation(new BigNumber(501)));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10h-observe-refused-501"), _module.__default.Next(_6_reg501, _module.Event.create_Observe(_dafny.ONE, new BigNumber(501), new BigNumber(501))));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R10i-protected-release-no-auth"), _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Reserve(_dafny.ONE, true), _module.Event.create_ReleaseAuthorized(_dafny.ONE))));
      let _7_base;
      _7_base = _module.__default.Run(_module.__default.Init(), _dafny.Seq.of(_module.Event.create_Admit(_dafny.ONE)));
      _module.__default.Row(_dafny.Seq.UnicodeFromString("R07-after-admit"), _7_base);
      return;
    }
    static Init() {
      return _module.State.create_State(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO, _module.Phase.create_Idle(), _dafny.ZERO, _dafny.ZERO, _dafny.Set.fromElements(), _dafny.ZERO, _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.Set.fromElements(), _dafny.ZERO, _dafny.Set.fromElements(), _dafny.ZERO, _dafny.ZERO, _dafny.ZERO, _dafny.Map.Empty.slice(), false, false, false, false, false, _dafny.ZERO, false, _dafny.ZERO);
    };
    static HoldReasons(st) {
      return (((((((st).dtor_activeRun) ? (_dafny.Set.fromElements(_module.HoldReason.create_ActiveRun())) : (_dafny.Set.fromElements()))).Union((((st).dtor_pendingPrompt) ? (_dafny.Set.fromElements(_module.HoldReason.create_PendingPrompt())) : (_dafny.Set.fromElements())))).Union((((st).dtor_scheduledContinuation) ? (_dafny.Set.fromElements(_module.HoldReason.create_ScheduledContinuation())) : (_dafny.Set.fromElements())))).Union((((_dafny.ZERO).isLessThan(new BigNumber(((st).dtor_held).length))) ? (_dafny.Set.fromElements(_module.HoldReason.create_TerminalObservation())) : (_dafny.Set.fromElements())))).Union((((st).dtor_runningBackgroundJob) ? (_dafny.Set.fromElements(_module.HoldReason.create_BackgroundJob())) : (_dafny.Set.fromElements())));
    };
    static CompletionAuthorized(st) {
      return (new BigNumber((_module.__default.HoldReasons(st)).length)).isEqualTo(_dafny.ZERO);
    };
    static ReconcileVerdict(reqOwner, recordedOwner, pgid, origPgid) {
      if (!(reqOwner).isEqualTo(recordedOwner)) {
        return _module.ContainmentVerdict.create_OwnerMismatch();
      } else if (((pgid).isEqualTo(_dafny.ZERO)) || ((origPgid).isEqualTo(_dafny.ZERO))) {
        return _module.ContainmentVerdict.create_InsufficientEvidence();
      } else if (!(pgid).isEqualTo(origPgid)) {
        return _module.ContainmentVerdict.create_StaleEvidence();
      } else {
        return _module.ContainmentVerdict.create_Resolved();
      }
    };
    static Next(st, ev) {
      let _source0 = ev;
      {
        if (_source0.is_Admit) {
          let _0_newOwner = (_source0).newOwner;
          let _1_dt__update__tmp_h0 = st;
          let _2_dt__update_hpendingPrompt_h0 = false;
          let _3_dt__update_hactiveRun_h0 = true;
          let _4_dt__update_hwriter_h0 = _0_newOwner;
          let _5_dt__update_hphase_h0 = _module.Phase.create_Streaming();
          let _6_dt__update_howner_h0 = _0_newOwner;
          let _7_dt__update_hadmissions_h0 = ((st).dtor_admissions).plus(_dafny.ONE);
          let _8_dt__update_hgen_h0 = ((st).dtor_gen).plus(_dafny.ONE);
          return _module.State.create_State(_8_dt__update_hgen_h0, _7_dt__update_hadmissions_h0, _6_dt__update_howner_h0, _5_dt__update_hphase_h0, _4_dt__update_hwriter_h0, (_1_dt__update__tmp_h0).dtor_publishes, (_1_dt__update__tmp_h0).dtor_publishedKeys, (_1_dt__update__tmp_h0).dtor_markerReason, (_1_dt__update__tmp_h0).dtor_held, (_1_dt__update__tmp_h0).dtor_receipts, (_1_dt__update__tmp_h0).dtor_secondary, (_1_dt__update__tmp_h0).dtor_refused, (_1_dt__update__tmp_h0).dtor_unretained, (_1_dt__update__tmp_h0).dtor_containment, (_1_dt__update__tmp_h0).dtor_observed, (_1_dt__update__tmp_h0).dtor_settlements, (_1_dt__update__tmp_h0).dtor_deferrals, (_1_dt__update__tmp_h0).dtor_epoch, (_1_dt__update__tmp_h0).dtor_episodeConsumed, (_1_dt__update__tmp_h0).dtor_totalConsumed, (_1_dt__update__tmp_h0).dtor_reservations, _3_dt__update_hactiveRun_h0, _2_dt__update_hpendingPrompt_h0, (_1_dt__update__tmp_h0).dtor_scheduledContinuation, (_1_dt__update__tmp_h0).dtor_runningBackgroundJob, (_1_dt__update__tmp_h0).dtor_authorized, (_1_dt__update__tmp_h0).dtor_authHolds, (_1_dt__update__tmp_h0).dtor_completed, (_1_dt__update__tmp_h0).dtor_commits);
        }
      }
      {
        if (_source0.is_RunEnd) {
          let _9_actor = (_source0).actor;
          if ((_9_actor).isEqualTo((st).dtor_owner)) {
            let _10_dt__update__tmp_h1 = st;
            let _11_dt__update_hactiveRun_h1 = false;
            return _module.State.create_State((_10_dt__update__tmp_h1).dtor_gen, (_10_dt__update__tmp_h1).dtor_admissions, (_10_dt__update__tmp_h1).dtor_owner, (_10_dt__update__tmp_h1).dtor_phase, (_10_dt__update__tmp_h1).dtor_writer, (_10_dt__update__tmp_h1).dtor_publishes, (_10_dt__update__tmp_h1).dtor_publishedKeys, (_10_dt__update__tmp_h1).dtor_markerReason, (_10_dt__update__tmp_h1).dtor_held, (_10_dt__update__tmp_h1).dtor_receipts, (_10_dt__update__tmp_h1).dtor_secondary, (_10_dt__update__tmp_h1).dtor_refused, (_10_dt__update__tmp_h1).dtor_unretained, (_10_dt__update__tmp_h1).dtor_containment, (_10_dt__update__tmp_h1).dtor_observed, (_10_dt__update__tmp_h1).dtor_settlements, (_10_dt__update__tmp_h1).dtor_deferrals, (_10_dt__update__tmp_h1).dtor_epoch, (_10_dt__update__tmp_h1).dtor_episodeConsumed, (_10_dt__update__tmp_h1).dtor_totalConsumed, (_10_dt__update__tmp_h1).dtor_reservations, _11_dt__update_hactiveRun_h1, (_10_dt__update__tmp_h1).dtor_pendingPrompt, (_10_dt__update__tmp_h1).dtor_scheduledContinuation, (_10_dt__update__tmp_h1).dtor_runningBackgroundJob, (_10_dt__update__tmp_h1).dtor_authorized, (_10_dt__update__tmp_h1).dtor_authHolds, (_10_dt__update__tmp_h1).dtor_completed, (_10_dt__update__tmp_h1).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_PhaseWrite) {
          let _12_writer = (_source0).writer;
          let _13_capturedOwner = (_source0).capturedOwner;
          let _14_p = (_source0).phase;
          if ((_13_capturedOwner).isEqualTo((st).dtor_owner)) {
            let _15_dt__update__tmp_h2 = st;
            let _16_dt__update_hwriter_h1 = _12_writer;
            let _17_dt__update_hphase_h1 = _14_p;
            return _module.State.create_State((_15_dt__update__tmp_h2).dtor_gen, (_15_dt__update__tmp_h2).dtor_admissions, (_15_dt__update__tmp_h2).dtor_owner, _17_dt__update_hphase_h1, _16_dt__update_hwriter_h1, (_15_dt__update__tmp_h2).dtor_publishes, (_15_dt__update__tmp_h2).dtor_publishedKeys, (_15_dt__update__tmp_h2).dtor_markerReason, (_15_dt__update__tmp_h2).dtor_held, (_15_dt__update__tmp_h2).dtor_receipts, (_15_dt__update__tmp_h2).dtor_secondary, (_15_dt__update__tmp_h2).dtor_refused, (_15_dt__update__tmp_h2).dtor_unretained, (_15_dt__update__tmp_h2).dtor_containment, (_15_dt__update__tmp_h2).dtor_observed, (_15_dt__update__tmp_h2).dtor_settlements, (_15_dt__update__tmp_h2).dtor_deferrals, (_15_dt__update__tmp_h2).dtor_epoch, (_15_dt__update__tmp_h2).dtor_episodeConsumed, (_15_dt__update__tmp_h2).dtor_totalConsumed, (_15_dt__update__tmp_h2).dtor_reservations, (_15_dt__update__tmp_h2).dtor_activeRun, (_15_dt__update__tmp_h2).dtor_pendingPrompt, (_15_dt__update__tmp_h2).dtor_scheduledContinuation, (_15_dt__update__tmp_h2).dtor_runningBackgroundJob, (_15_dt__update__tmp_h2).dtor_authorized, (_15_dt__update__tmp_h2).dtor_authHolds, (_15_dt__update__tmp_h2).dtor_completed, (_15_dt__update__tmp_h2).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_PublishIntervention) {
          let _18_key = (_source0).key;
          let _19_g = (_source0).capturedGen;
          let _20_o = (_source0).capturedOwner;
          let _21_e = (_source0).capturedEpoch;
          let _22_r = (_source0).reason;
          if ((((_19_g).isEqualTo((st).dtor_gen)) && ((_20_o).isEqualTo((st).dtor_owner))) && ((_21_e).isEqualTo((st).dtor_epoch))) {
            if (((st).dtor_publishedKeys).contains(_18_key)) {
              return st;
            } else {
              let _23_dt__update__tmp_h3 = st;
              let _24_dt__update_hwriter_h2 = (st).dtor_owner;
              let _25_dt__update_hphase_h2 = _module.Phase.create_Stalled();
              let _26_dt__update_hmarkerReason_h0 = _22_r;
              let _27_dt__update_hpublishes_h0 = ((st).dtor_publishes).plus(_dafny.ONE);
              let _28_dt__update_hpublishedKeys_h0 = ((st).dtor_publishedKeys).Union(_dafny.Set.fromElements(_18_key));
              return _module.State.create_State((_23_dt__update__tmp_h3).dtor_gen, (_23_dt__update__tmp_h3).dtor_admissions, (_23_dt__update__tmp_h3).dtor_owner, _25_dt__update_hphase_h2, _24_dt__update_hwriter_h2, _27_dt__update_hpublishes_h0, _28_dt__update_hpublishedKeys_h0, _26_dt__update_hmarkerReason_h0, (_23_dt__update__tmp_h3).dtor_held, (_23_dt__update__tmp_h3).dtor_receipts, (_23_dt__update__tmp_h3).dtor_secondary, (_23_dt__update__tmp_h3).dtor_refused, (_23_dt__update__tmp_h3).dtor_unretained, (_23_dt__update__tmp_h3).dtor_containment, (_23_dt__update__tmp_h3).dtor_observed, (_23_dt__update__tmp_h3).dtor_settlements, (_23_dt__update__tmp_h3).dtor_deferrals, (_23_dt__update__tmp_h3).dtor_epoch, (_23_dt__update__tmp_h3).dtor_episodeConsumed, (_23_dt__update__tmp_h3).dtor_totalConsumed, (_23_dt__update__tmp_h3).dtor_reservations, (_23_dt__update__tmp_h3).dtor_activeRun, (_23_dt__update__tmp_h3).dtor_pendingPrompt, (_23_dt__update__tmp_h3).dtor_scheduledContinuation, (_23_dt__update__tmp_h3).dtor_runningBackgroundJob, (_23_dt__update__tmp_h3).dtor_authorized, (_23_dt__update__tmp_h3).dtor_authHolds, (_23_dt__update__tmp_h3).dtor_completed, (_23_dt__update__tmp_h3).dtor_commits);
            }
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_RegisterObligation) {
          let _29_job = (_source0).job;
          if ((((st).dtor_held).contains(_29_job)) || (((st).dtor_observed).contains(_29_job))) {
            return st;
          } else {
            let _30_dt__update__tmp_h4 = st;
            let _31_dt__update_hheld_h0 = ((st).dtor_held).Union(_dafny.Set.fromElements(_29_job));
            return _module.State.create_State((_30_dt__update__tmp_h4).dtor_gen, (_30_dt__update__tmp_h4).dtor_admissions, (_30_dt__update__tmp_h4).dtor_owner, (_30_dt__update__tmp_h4).dtor_phase, (_30_dt__update__tmp_h4).dtor_writer, (_30_dt__update__tmp_h4).dtor_publishes, (_30_dt__update__tmp_h4).dtor_publishedKeys, (_30_dt__update__tmp_h4).dtor_markerReason, _31_dt__update_hheld_h0, (_30_dt__update__tmp_h4).dtor_receipts, (_30_dt__update__tmp_h4).dtor_secondary, (_30_dt__update__tmp_h4).dtor_refused, (_30_dt__update__tmp_h4).dtor_unretained, (_30_dt__update__tmp_h4).dtor_containment, (_30_dt__update__tmp_h4).dtor_observed, (_30_dt__update__tmp_h4).dtor_settlements, (_30_dt__update__tmp_h4).dtor_deferrals, (_30_dt__update__tmp_h4).dtor_epoch, (_30_dt__update__tmp_h4).dtor_episodeConsumed, (_30_dt__update__tmp_h4).dtor_totalConsumed, (_30_dt__update__tmp_h4).dtor_reservations, (_30_dt__update__tmp_h4).dtor_activeRun, (_30_dt__update__tmp_h4).dtor_pendingPrompt, (_30_dt__update__tmp_h4).dtor_scheduledContinuation, (_30_dt__update__tmp_h4).dtor_runningBackgroundJob, (_30_dt__update__tmp_h4).dtor_authorized, (_30_dt__update__tmp_h4).dtor_authHolds, (_30_dt__update__tmp_h4).dtor_completed, (_30_dt__update__tmp_h4).dtor_commits);
          }
        }
      }
      {
        if (_source0.is_RecordReceipt) {
          let _32_job = (_source0).job;
          if ((((st).dtor_receipts).contains(_32_job)) || (((st).dtor_secondary).contains(_32_job))) {
            return st;
          } else if ((new BigNumber(((st).dtor_receipts).length)).isLessThan(_module.__default.MAX__TERMINAL__RECEIPTS)) {
            let _33_dt__update__tmp_h5 = st;
            let _34_dt__update_hreceipts_h0 = ((st).dtor_receipts).Union(_dafny.Set.fromElements(_32_job));
            return _module.State.create_State((_33_dt__update__tmp_h5).dtor_gen, (_33_dt__update__tmp_h5).dtor_admissions, (_33_dt__update__tmp_h5).dtor_owner, (_33_dt__update__tmp_h5).dtor_phase, (_33_dt__update__tmp_h5).dtor_writer, (_33_dt__update__tmp_h5).dtor_publishes, (_33_dt__update__tmp_h5).dtor_publishedKeys, (_33_dt__update__tmp_h5).dtor_markerReason, (_33_dt__update__tmp_h5).dtor_held, _34_dt__update_hreceipts_h0, (_33_dt__update__tmp_h5).dtor_secondary, (_33_dt__update__tmp_h5).dtor_refused, (_33_dt__update__tmp_h5).dtor_unretained, (_33_dt__update__tmp_h5).dtor_containment, (_33_dt__update__tmp_h5).dtor_observed, (_33_dt__update__tmp_h5).dtor_settlements, (_33_dt__update__tmp_h5).dtor_deferrals, (_33_dt__update__tmp_h5).dtor_epoch, (_33_dt__update__tmp_h5).dtor_episodeConsumed, (_33_dt__update__tmp_h5).dtor_totalConsumed, (_33_dt__update__tmp_h5).dtor_reservations, (_33_dt__update__tmp_h5).dtor_activeRun, (_33_dt__update__tmp_h5).dtor_pendingPrompt, (_33_dt__update__tmp_h5).dtor_scheduledContinuation, (_33_dt__update__tmp_h5).dtor_runningBackgroundJob, (_33_dt__update__tmp_h5).dtor_authorized, (_33_dt__update__tmp_h5).dtor_authHolds, (_33_dt__update__tmp_h5).dtor_completed, (_33_dt__update__tmp_h5).dtor_commits);
          } else if ((new BigNumber(((st).dtor_secondary).length)).isLessThan(_module.__default.MAX__TERMINAL__RECEIPTS)) {
            let _35_dt__update__tmp_h6 = st;
            let _36_dt__update_hsecondary_h0 = ((st).dtor_secondary).Union(_dafny.Set.fromElements(_32_job));
            return _module.State.create_State((_35_dt__update__tmp_h6).dtor_gen, (_35_dt__update__tmp_h6).dtor_admissions, (_35_dt__update__tmp_h6).dtor_owner, (_35_dt__update__tmp_h6).dtor_phase, (_35_dt__update__tmp_h6).dtor_writer, (_35_dt__update__tmp_h6).dtor_publishes, (_35_dt__update__tmp_h6).dtor_publishedKeys, (_35_dt__update__tmp_h6).dtor_markerReason, (_35_dt__update__tmp_h6).dtor_held, (_35_dt__update__tmp_h6).dtor_receipts, _36_dt__update_hsecondary_h0, (_35_dt__update__tmp_h6).dtor_refused, (_35_dt__update__tmp_h6).dtor_unretained, (_35_dt__update__tmp_h6).dtor_containment, (_35_dt__update__tmp_h6).dtor_observed, (_35_dt__update__tmp_h6).dtor_settlements, (_35_dt__update__tmp_h6).dtor_deferrals, (_35_dt__update__tmp_h6).dtor_epoch, (_35_dt__update__tmp_h6).dtor_episodeConsumed, (_35_dt__update__tmp_h6).dtor_totalConsumed, (_35_dt__update__tmp_h6).dtor_reservations, (_35_dt__update__tmp_h6).dtor_activeRun, (_35_dt__update__tmp_h6).dtor_pendingPrompt, (_35_dt__update__tmp_h6).dtor_scheduledContinuation, (_35_dt__update__tmp_h6).dtor_runningBackgroundJob, (_35_dt__update__tmp_h6).dtor_authorized, (_35_dt__update__tmp_h6).dtor_authHolds, (_35_dt__update__tmp_h6).dtor_completed, (_35_dt__update__tmp_h6).dtor_commits);
          } else if (((st).dtor_observed).contains(_32_job)) {
            return st;
          } else {
            let _37_dt__update__tmp_h7 = st;
            let _38_dt__update_hrefused_h0 = ((st).dtor_refused).Union(_dafny.Set.fromElements(_32_job));
            return _module.State.create_State((_37_dt__update__tmp_h7).dtor_gen, (_37_dt__update__tmp_h7).dtor_admissions, (_37_dt__update__tmp_h7).dtor_owner, (_37_dt__update__tmp_h7).dtor_phase, (_37_dt__update__tmp_h7).dtor_writer, (_37_dt__update__tmp_h7).dtor_publishes, (_37_dt__update__tmp_h7).dtor_publishedKeys, (_37_dt__update__tmp_h7).dtor_markerReason, (_37_dt__update__tmp_h7).dtor_held, (_37_dt__update__tmp_h7).dtor_receipts, (_37_dt__update__tmp_h7).dtor_secondary, _38_dt__update_hrefused_h0, (_37_dt__update__tmp_h7).dtor_unretained, (_37_dt__update__tmp_h7).dtor_containment, (_37_dt__update__tmp_h7).dtor_observed, (_37_dt__update__tmp_h7).dtor_settlements, (_37_dt__update__tmp_h7).dtor_deferrals, (_37_dt__update__tmp_h7).dtor_epoch, (_37_dt__update__tmp_h7).dtor_episodeConsumed, (_37_dt__update__tmp_h7).dtor_totalConsumed, (_37_dt__update__tmp_h7).dtor_reservations, (_37_dt__update__tmp_h7).dtor_activeRun, (_37_dt__update__tmp_h7).dtor_pendingPrompt, (_37_dt__update__tmp_h7).dtor_scheduledContinuation, (_37_dt__update__tmp_h7).dtor_runningBackgroundJob, (_37_dt__update__tmp_h7).dtor_authorized, (_37_dt__update__tmp_h7).dtor_authHolds, (_37_dt__update__tmp_h7).dtor_completed, (_37_dt__update__tmp_h7).dtor_commits);
          }
        }
      }
      {
        if (_source0.is_RetainUnretained) {
          let _39_job = (_source0).job;
          if (((new BigNumber(((st).dtor_receipts).length)).isLessThan(_module.__default.MAX__TERMINAL__RECEIPTS)) || (((st).dtor_observed).contains(_39_job))) {
            return st;
          } else {
            let _40_dt__update__tmp_h8 = st;
            let _41_dt__update_hunretained_h0 = ((st).dtor_unretained).Union(_dafny.Set.fromElements(_39_job));
            return _module.State.create_State((_40_dt__update__tmp_h8).dtor_gen, (_40_dt__update__tmp_h8).dtor_admissions, (_40_dt__update__tmp_h8).dtor_owner, (_40_dt__update__tmp_h8).dtor_phase, (_40_dt__update__tmp_h8).dtor_writer, (_40_dt__update__tmp_h8).dtor_publishes, (_40_dt__update__tmp_h8).dtor_publishedKeys, (_40_dt__update__tmp_h8).dtor_markerReason, (_40_dt__update__tmp_h8).dtor_held, (_40_dt__update__tmp_h8).dtor_receipts, (_40_dt__update__tmp_h8).dtor_secondary, (_40_dt__update__tmp_h8).dtor_refused, _41_dt__update_hunretained_h0, (_40_dt__update__tmp_h8).dtor_containment, (_40_dt__update__tmp_h8).dtor_observed, (_40_dt__update__tmp_h8).dtor_settlements, (_40_dt__update__tmp_h8).dtor_deferrals, (_40_dt__update__tmp_h8).dtor_epoch, (_40_dt__update__tmp_h8).dtor_episodeConsumed, (_40_dt__update__tmp_h8).dtor_totalConsumed, (_40_dt__update__tmp_h8).dtor_reservations, (_40_dt__update__tmp_h8).dtor_activeRun, (_40_dt__update__tmp_h8).dtor_pendingPrompt, (_40_dt__update__tmp_h8).dtor_scheduledContinuation, (_40_dt__update__tmp_h8).dtor_runningBackgroundJob, (_40_dt__update__tmp_h8).dtor_authorized, (_40_dt__update__tmp_h8).dtor_authHolds, (_40_dt__update__tmp_h8).dtor_completed, (_40_dt__update__tmp_h8).dtor_commits);
          }
        }
      }
      {
        if (_source0.is_Reserve) {
          let _42_id = (_source0).id;
          let _43_isProtected = (_source0).isProtected;
          if (((st).dtor_reservations).contains(_42_id)) {
            return st;
          } else {
            let _44_dt__update__tmp_h9 = st;
            let _45_dt__update_hreservations_h0 = ((st).dtor_reservations).update(_42_id, _43_isProtected);
            return _module.State.create_State((_44_dt__update__tmp_h9).dtor_gen, (_44_dt__update__tmp_h9).dtor_admissions, (_44_dt__update__tmp_h9).dtor_owner, (_44_dt__update__tmp_h9).dtor_phase, (_44_dt__update__tmp_h9).dtor_writer, (_44_dt__update__tmp_h9).dtor_publishes, (_44_dt__update__tmp_h9).dtor_publishedKeys, (_44_dt__update__tmp_h9).dtor_markerReason, (_44_dt__update__tmp_h9).dtor_held, (_44_dt__update__tmp_h9).dtor_receipts, (_44_dt__update__tmp_h9).dtor_secondary, (_44_dt__update__tmp_h9).dtor_refused, (_44_dt__update__tmp_h9).dtor_unretained, (_44_dt__update__tmp_h9).dtor_containment, (_44_dt__update__tmp_h9).dtor_observed, (_44_dt__update__tmp_h9).dtor_settlements, (_44_dt__update__tmp_h9).dtor_deferrals, (_44_dt__update__tmp_h9).dtor_epoch, (_44_dt__update__tmp_h9).dtor_episodeConsumed, (_44_dt__update__tmp_h9).dtor_totalConsumed, _45_dt__update_hreservations_h0, (_44_dt__update__tmp_h9).dtor_activeRun, (_44_dt__update__tmp_h9).dtor_pendingPrompt, (_44_dt__update__tmp_h9).dtor_scheduledContinuation, (_44_dt__update__tmp_h9).dtor_runningBackgroundJob, (_44_dt__update__tmp_h9).dtor_authorized, (_44_dt__update__tmp_h9).dtor_authHolds, (_44_dt__update__tmp_h9).dtor_completed, (_44_dt__update__tmp_h9).dtor_commits);
          }
        }
      }
      {
        if (_source0.is_PressureEvict) {
          let _46_id = (_source0).id;
          if ((((st).dtor_reservations).contains(_46_id)) && (!(((st).dtor_reservations).get(_46_id)))) {
            let _47_dt__update__tmp_h10 = st;
            let _48_dt__update_hreservations_h1 = ((st).dtor_reservations).Subtract(_dafny.Set.fromElements(_46_id));
            return _module.State.create_State((_47_dt__update__tmp_h10).dtor_gen, (_47_dt__update__tmp_h10).dtor_admissions, (_47_dt__update__tmp_h10).dtor_owner, (_47_dt__update__tmp_h10).dtor_phase, (_47_dt__update__tmp_h10).dtor_writer, (_47_dt__update__tmp_h10).dtor_publishes, (_47_dt__update__tmp_h10).dtor_publishedKeys, (_47_dt__update__tmp_h10).dtor_markerReason, (_47_dt__update__tmp_h10).dtor_held, (_47_dt__update__tmp_h10).dtor_receipts, (_47_dt__update__tmp_h10).dtor_secondary, (_47_dt__update__tmp_h10).dtor_refused, (_47_dt__update__tmp_h10).dtor_unretained, (_47_dt__update__tmp_h10).dtor_containment, (_47_dt__update__tmp_h10).dtor_observed, (_47_dt__update__tmp_h10).dtor_settlements, (_47_dt__update__tmp_h10).dtor_deferrals, (_47_dt__update__tmp_h10).dtor_epoch, (_47_dt__update__tmp_h10).dtor_episodeConsumed, (_47_dt__update__tmp_h10).dtor_totalConsumed, _48_dt__update_hreservations_h1, (_47_dt__update__tmp_h10).dtor_activeRun, (_47_dt__update__tmp_h10).dtor_pendingPrompt, (_47_dt__update__tmp_h10).dtor_scheduledContinuation, (_47_dt__update__tmp_h10).dtor_runningBackgroundJob, (_47_dt__update__tmp_h10).dtor_authorized, (_47_dt__update__tmp_h10).dtor_authHolds, (_47_dt__update__tmp_h10).dtor_completed, (_47_dt__update__tmp_h10).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_ReleaseAuthorized) {
          let _49_id = (_source0).id;
          if (((st).dtor_reservations).contains(_49_id)) {
            let _50_dt__update__tmp_h11 = st;
            let _51_dt__update_hreservations_h2 = ((st).dtor_reservations).Subtract(_dafny.Set.fromElements(_49_id));
            return _module.State.create_State((_50_dt__update__tmp_h11).dtor_gen, (_50_dt__update__tmp_h11).dtor_admissions, (_50_dt__update__tmp_h11).dtor_owner, (_50_dt__update__tmp_h11).dtor_phase, (_50_dt__update__tmp_h11).dtor_writer, (_50_dt__update__tmp_h11).dtor_publishes, (_50_dt__update__tmp_h11).dtor_publishedKeys, (_50_dt__update__tmp_h11).dtor_markerReason, (_50_dt__update__tmp_h11).dtor_held, (_50_dt__update__tmp_h11).dtor_receipts, (_50_dt__update__tmp_h11).dtor_secondary, (_50_dt__update__tmp_h11).dtor_refused, (_50_dt__update__tmp_h11).dtor_unretained, (_50_dt__update__tmp_h11).dtor_containment, (_50_dt__update__tmp_h11).dtor_observed, (_50_dt__update__tmp_h11).dtor_settlements, (_50_dt__update__tmp_h11).dtor_deferrals, (_50_dt__update__tmp_h11).dtor_epoch, (_50_dt__update__tmp_h11).dtor_episodeConsumed, (_50_dt__update__tmp_h11).dtor_totalConsumed, _51_dt__update_hreservations_h2, (_50_dt__update__tmp_h11).dtor_activeRun, (_50_dt__update__tmp_h11).dtor_pendingPrompt, (_50_dt__update__tmp_h11).dtor_scheduledContinuation, (_50_dt__update__tmp_h11).dtor_runningBackgroundJob, (_50_dt__update__tmp_h11).dtor_authorized, (_50_dt__update__tmp_h11).dtor_authHolds, (_50_dt__update__tmp_h11).dtor_completed, (_50_dt__update__tmp_h11).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_SnapshotObserve) {
          let _52_observer = (_source0).observer;
          let _53_job = (_source0).job;
          let _54_inv = (_source0).inv;
          if (((_52_observer).isEqualTo((st).dtor_owner)) && (((st).dtor_held).contains(_53_job))) {
            let _55_dt__update__tmp_h12 = st;
            let _56_dt__update_hdeferrals_h0 = ((st).dtor_deferrals).Union(_dafny.Set.fromElements(_module.Deferral.create_Deferral(_54_inv, _53_job)));
            return _module.State.create_State((_55_dt__update__tmp_h12).dtor_gen, (_55_dt__update__tmp_h12).dtor_admissions, (_55_dt__update__tmp_h12).dtor_owner, (_55_dt__update__tmp_h12).dtor_phase, (_55_dt__update__tmp_h12).dtor_writer, (_55_dt__update__tmp_h12).dtor_publishes, (_55_dt__update__tmp_h12).dtor_publishedKeys, (_55_dt__update__tmp_h12).dtor_markerReason, (_55_dt__update__tmp_h12).dtor_held, (_55_dt__update__tmp_h12).dtor_receipts, (_55_dt__update__tmp_h12).dtor_secondary, (_55_dt__update__tmp_h12).dtor_refused, (_55_dt__update__tmp_h12).dtor_unretained, (_55_dt__update__tmp_h12).dtor_containment, (_55_dt__update__tmp_h12).dtor_observed, (_55_dt__update__tmp_h12).dtor_settlements, _56_dt__update_hdeferrals_h0, (_55_dt__update__tmp_h12).dtor_epoch, (_55_dt__update__tmp_h12).dtor_episodeConsumed, (_55_dt__update__tmp_h12).dtor_totalConsumed, (_55_dt__update__tmp_h12).dtor_reservations, (_55_dt__update__tmp_h12).dtor_activeRun, (_55_dt__update__tmp_h12).dtor_pendingPrompt, (_55_dt__update__tmp_h12).dtor_scheduledContinuation, (_55_dt__update__tmp_h12).dtor_runningBackgroundJob, (_55_dt__update__tmp_h12).dtor_authorized, (_55_dt__update__tmp_h12).dtor_authHolds, (_55_dt__update__tmp_h12).dtor_completed, (_55_dt__update__tmp_h12).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_CommitHandoff) {
          let _57_inv = (_source0).inv;
          let _58_job = (_source0).job;
          if ((((st).dtor_deferrals).contains(_module.Deferral.create_Deferral(_57_inv, _58_job))) && (((st).dtor_held).contains(_58_job))) {
            let _59_dt__update__tmp_h13 = st;
            let _60_dt__update_hepisodeConsumed_h0 = _dafny.ZERO;
            let _61_dt__update_hepoch_h0 = ((st).dtor_epoch).plus(_dafny.ONE);
            let _62_dt__update_hsettlements_h0 = ((st).dtor_settlements).plus(_dafny.ONE);
            let _63_dt__update_hobserved_h0 = ((st).dtor_observed).Union(_dafny.Set.fromElements(_58_job));
            let _64_dt__update_hheld_h1 = ((st).dtor_held).Difference(_dafny.Set.fromElements(_58_job));
            let _65_dt__update_hdeferrals_h1 = ((st).dtor_deferrals).Difference(_dafny.Set.fromElements(_module.Deferral.create_Deferral(_57_inv, _58_job)));
            return _module.State.create_State((_59_dt__update__tmp_h13).dtor_gen, (_59_dt__update__tmp_h13).dtor_admissions, (_59_dt__update__tmp_h13).dtor_owner, (_59_dt__update__tmp_h13).dtor_phase, (_59_dt__update__tmp_h13).dtor_writer, (_59_dt__update__tmp_h13).dtor_publishes, (_59_dt__update__tmp_h13).dtor_publishedKeys, (_59_dt__update__tmp_h13).dtor_markerReason, _64_dt__update_hheld_h1, (_59_dt__update__tmp_h13).dtor_receipts, (_59_dt__update__tmp_h13).dtor_secondary, (_59_dt__update__tmp_h13).dtor_refused, (_59_dt__update__tmp_h13).dtor_unretained, (_59_dt__update__tmp_h13).dtor_containment, _63_dt__update_hobserved_h0, _62_dt__update_hsettlements_h0, _65_dt__update_hdeferrals_h1, _61_dt__update_hepoch_h0, _60_dt__update_hepisodeConsumed_h0, (_59_dt__update__tmp_h13).dtor_totalConsumed, (_59_dt__update__tmp_h13).dtor_reservations, (_59_dt__update__tmp_h13).dtor_activeRun, (_59_dt__update__tmp_h13).dtor_pendingPrompt, (_59_dt__update__tmp_h13).dtor_scheduledContinuation, (_59_dt__update__tmp_h13).dtor_runningBackgroundJob, (_59_dt__update__tmp_h13).dtor_authorized, (_59_dt__update__tmp_h13).dtor_authHolds, (_59_dt__update__tmp_h13).dtor_completed, (_59_dt__update__tmp_h13).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_Observe) {
          let _66_observer = (_source0).observer;
          let _67_job = (_source0).job;
          let _68_evidenceFor = (_source0).evidenceFor;
          if (((((_66_observer).isEqualTo((st).dtor_owner)) && ((_68_evidenceFor).isEqualTo(_67_job))) && (((st).dtor_held).contains(_67_job))) && ((((st).dtor_receipts).contains(_67_job)) || (((st).dtor_secondary).contains(_67_job)))) {
            let _69_dt__update__tmp_h14 = st;
            let _70_dt__update_hepisodeConsumed_h1 = _dafny.ZERO;
            let _71_dt__update_hepoch_h1 = ((st).dtor_epoch).plus(_dafny.ONE);
            let _72_dt__update_hsettlements_h1 = ((st).dtor_settlements).plus(_dafny.ONE);
            let _73_dt__update_hobserved_h1 = ((st).dtor_observed).Union(_dafny.Set.fromElements(_67_job));
            let _74_dt__update_hsecondary_h1 = ((st).dtor_secondary).Difference(_dafny.Set.fromElements(_67_job));
            let _75_dt__update_hreceipts_h1 = ((st).dtor_receipts).Difference(_dafny.Set.fromElements(_67_job));
            let _76_dt__update_hheld_h2 = ((st).dtor_held).Difference(_dafny.Set.fromElements(_67_job));
            return _module.State.create_State((_69_dt__update__tmp_h14).dtor_gen, (_69_dt__update__tmp_h14).dtor_admissions, (_69_dt__update__tmp_h14).dtor_owner, (_69_dt__update__tmp_h14).dtor_phase, (_69_dt__update__tmp_h14).dtor_writer, (_69_dt__update__tmp_h14).dtor_publishes, (_69_dt__update__tmp_h14).dtor_publishedKeys, (_69_dt__update__tmp_h14).dtor_markerReason, _76_dt__update_hheld_h2, _75_dt__update_hreceipts_h1, _74_dt__update_hsecondary_h1, (_69_dt__update__tmp_h14).dtor_refused, (_69_dt__update__tmp_h14).dtor_unretained, (_69_dt__update__tmp_h14).dtor_containment, _73_dt__update_hobserved_h1, _72_dt__update_hsettlements_h1, (_69_dt__update__tmp_h14).dtor_deferrals, _71_dt__update_hepoch_h1, _70_dt__update_hepisodeConsumed_h1, (_69_dt__update__tmp_h14).dtor_totalConsumed, (_69_dt__update__tmp_h14).dtor_reservations, (_69_dt__update__tmp_h14).dtor_activeRun, (_69_dt__update__tmp_h14).dtor_pendingPrompt, (_69_dt__update__tmp_h14).dtor_scheduledContinuation, (_69_dt__update__tmp_h14).dtor_runningBackgroundJob, (_69_dt__update__tmp_h14).dtor_authorized, (_69_dt__update__tmp_h14).dtor_authHolds, (_69_dt__update__tmp_h14).dtor_completed, (_69_dt__update__tmp_h14).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_RecoveryInstruction) {
          let _77_actor = (_source0).actor;
          if ((((_77_actor).isEqualTo((st).dtor_owner)) && (((st).dtor_episodeConsumed).isLessThan(_module.__default.EPISODE__RECOVERY__ALLOWANCE))) && (((st).dtor_totalConsumed).isLessThan(_module.__default.ABSOLUTE__RECOVERY__CEILING))) {
            let _78_dt__update__tmp_h15 = st;
            let _79_dt__update_htotalConsumed_h0 = ((st).dtor_totalConsumed).plus(_dafny.ONE);
            let _80_dt__update_hepisodeConsumed_h2 = ((st).dtor_episodeConsumed).plus(_dafny.ONE);
            return _module.State.create_State((_78_dt__update__tmp_h15).dtor_gen, (_78_dt__update__tmp_h15).dtor_admissions, (_78_dt__update__tmp_h15).dtor_owner, (_78_dt__update__tmp_h15).dtor_phase, (_78_dt__update__tmp_h15).dtor_writer, (_78_dt__update__tmp_h15).dtor_publishes, (_78_dt__update__tmp_h15).dtor_publishedKeys, (_78_dt__update__tmp_h15).dtor_markerReason, (_78_dt__update__tmp_h15).dtor_held, (_78_dt__update__tmp_h15).dtor_receipts, (_78_dt__update__tmp_h15).dtor_secondary, (_78_dt__update__tmp_h15).dtor_refused, (_78_dt__update__tmp_h15).dtor_unretained, (_78_dt__update__tmp_h15).dtor_containment, (_78_dt__update__tmp_h15).dtor_observed, (_78_dt__update__tmp_h15).dtor_settlements, (_78_dt__update__tmp_h15).dtor_deferrals, (_78_dt__update__tmp_h15).dtor_epoch, _80_dt__update_hepisodeConsumed_h2, _79_dt__update_htotalConsumed_h0, (_78_dt__update__tmp_h15).dtor_reservations, (_78_dt__update__tmp_h15).dtor_activeRun, (_78_dt__update__tmp_h15).dtor_pendingPrompt, (_78_dt__update__tmp_h15).dtor_scheduledContinuation, (_78_dt__update__tmp_h15).dtor_runningBackgroundJob, (_78_dt__update__tmp_h15).dtor_authorized, (_78_dt__update__tmp_h15).dtor_authHolds, (_78_dt__update__tmp_h15).dtor_completed, (_78_dt__update__tmp_h15).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_ContainmentFail) {
          let _81_job = (_source0).job;
          let _82_dt__update__tmp_h16 = st;
          let _83_dt__update_hcontainment_h0 = ((st).dtor_containment).Union(_dafny.Set.fromElements(_81_job));
          return _module.State.create_State((_82_dt__update__tmp_h16).dtor_gen, (_82_dt__update__tmp_h16).dtor_admissions, (_82_dt__update__tmp_h16).dtor_owner, (_82_dt__update__tmp_h16).dtor_phase, (_82_dt__update__tmp_h16).dtor_writer, (_82_dt__update__tmp_h16).dtor_publishes, (_82_dt__update__tmp_h16).dtor_publishedKeys, (_82_dt__update__tmp_h16).dtor_markerReason, (_82_dt__update__tmp_h16).dtor_held, (_82_dt__update__tmp_h16).dtor_receipts, (_82_dt__update__tmp_h16).dtor_secondary, (_82_dt__update__tmp_h16).dtor_refused, (_82_dt__update__tmp_h16).dtor_unretained, _83_dt__update_hcontainment_h0, (_82_dt__update__tmp_h16).dtor_observed, (_82_dt__update__tmp_h16).dtor_settlements, (_82_dt__update__tmp_h16).dtor_deferrals, (_82_dt__update__tmp_h16).dtor_epoch, (_82_dt__update__tmp_h16).dtor_episodeConsumed, (_82_dt__update__tmp_h16).dtor_totalConsumed, (_82_dt__update__tmp_h16).dtor_reservations, (_82_dt__update__tmp_h16).dtor_activeRun, (_82_dt__update__tmp_h16).dtor_pendingPrompt, (_82_dt__update__tmp_h16).dtor_scheduledContinuation, (_82_dt__update__tmp_h16).dtor_runningBackgroundJob, (_82_dt__update__tmp_h16).dtor_authorized, (_82_dt__update__tmp_h16).dtor_authHolds, (_82_dt__update__tmp_h16).dtor_completed, (_82_dt__update__tmp_h16).dtor_commits);
        }
      }
      {
        if (_source0.is_Reconcile) {
          let _84_job = (_source0).job;
          let _85_reqOwner = (_source0).reqOwner;
          let _86_recordedOwner = (_source0).recordedOwner;
          let _87_pgid = (_source0).pgid;
          let _88_origPgid = (_source0).origPgid;
          if ((_dafny.areEqual(_module.__default.ReconcileVerdict(_85_reqOwner, _86_recordedOwner, _87_pgid, _88_origPgid), _module.ContainmentVerdict.create_Resolved())) && (((st).dtor_containment).contains(_84_job))) {
            let _89_dt__update__tmp_h17 = st;
            let _90_dt__update_hcontainment_h1 = ((st).dtor_containment).Difference(_dafny.Set.fromElements(_84_job));
            return _module.State.create_State((_89_dt__update__tmp_h17).dtor_gen, (_89_dt__update__tmp_h17).dtor_admissions, (_89_dt__update__tmp_h17).dtor_owner, (_89_dt__update__tmp_h17).dtor_phase, (_89_dt__update__tmp_h17).dtor_writer, (_89_dt__update__tmp_h17).dtor_publishes, (_89_dt__update__tmp_h17).dtor_publishedKeys, (_89_dt__update__tmp_h17).dtor_markerReason, (_89_dt__update__tmp_h17).dtor_held, (_89_dt__update__tmp_h17).dtor_receipts, (_89_dt__update__tmp_h17).dtor_secondary, (_89_dt__update__tmp_h17).dtor_refused, (_89_dt__update__tmp_h17).dtor_unretained, _90_dt__update_hcontainment_h1, (_89_dt__update__tmp_h17).dtor_observed, (_89_dt__update__tmp_h17).dtor_settlements, (_89_dt__update__tmp_h17).dtor_deferrals, (_89_dt__update__tmp_h17).dtor_epoch, (_89_dt__update__tmp_h17).dtor_episodeConsumed, (_89_dt__update__tmp_h17).dtor_totalConsumed, (_89_dt__update__tmp_h17).dtor_reservations, (_89_dt__update__tmp_h17).dtor_activeRun, (_89_dt__update__tmp_h17).dtor_pendingPrompt, (_89_dt__update__tmp_h17).dtor_scheduledContinuation, (_89_dt__update__tmp_h17).dtor_runningBackgroundJob, (_89_dt__update__tmp_h17).dtor_authorized, (_89_dt__update__tmp_h17).dtor_authHolds, (_89_dt__update__tmp_h17).dtor_completed, (_89_dt__update__tmp_h17).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        if (_source0.is_Authorize) {
          let _91_actor = (_source0).actor;
          if ((((_91_actor).isEqualTo((st).dtor_owner)) && (!((st).dtor_completed))) && (_module.__default.CompletionAuthorized(st))) {
            let _92_dt__update__tmp_h18 = st;
            let _93_dt__update_hauthHolds_h0 = new BigNumber((_module.__default.HoldReasons(st)).length);
            let _94_dt__update_hauthorized_h0 = true;
            return _module.State.create_State((_92_dt__update__tmp_h18).dtor_gen, (_92_dt__update__tmp_h18).dtor_admissions, (_92_dt__update__tmp_h18).dtor_owner, (_92_dt__update__tmp_h18).dtor_phase, (_92_dt__update__tmp_h18).dtor_writer, (_92_dt__update__tmp_h18).dtor_publishes, (_92_dt__update__tmp_h18).dtor_publishedKeys, (_92_dt__update__tmp_h18).dtor_markerReason, (_92_dt__update__tmp_h18).dtor_held, (_92_dt__update__tmp_h18).dtor_receipts, (_92_dt__update__tmp_h18).dtor_secondary, (_92_dt__update__tmp_h18).dtor_refused, (_92_dt__update__tmp_h18).dtor_unretained, (_92_dt__update__tmp_h18).dtor_containment, (_92_dt__update__tmp_h18).dtor_observed, (_92_dt__update__tmp_h18).dtor_settlements, (_92_dt__update__tmp_h18).dtor_deferrals, (_92_dt__update__tmp_h18).dtor_epoch, (_92_dt__update__tmp_h18).dtor_episodeConsumed, (_92_dt__update__tmp_h18).dtor_totalConsumed, (_92_dt__update__tmp_h18).dtor_reservations, (_92_dt__update__tmp_h18).dtor_activeRun, (_92_dt__update__tmp_h18).dtor_pendingPrompt, (_92_dt__update__tmp_h18).dtor_scheduledContinuation, (_92_dt__update__tmp_h18).dtor_runningBackgroundJob, _94_dt__update_hauthorized_h0, _93_dt__update_hauthHolds_h0, (_92_dt__update__tmp_h18).dtor_completed, (_92_dt__update__tmp_h18).dtor_commits);
          } else {
            return st;
          }
        }
      }
      {
        let _95_actor = (_source0).actor;
        let _96_capturedGen = (_source0).capturedGen;
        if ((((((_95_actor).isEqualTo((st).dtor_owner)) && ((_96_capturedGen).isEqualTo((st).dtor_gen))) && ((st).dtor_authorized)) && (!((st).dtor_completed))) && (_module.__default.CompletionAuthorized(st))) {
          let _97_dt__update__tmp_h19 = st;
          let _98_dt__update_hauthorized_h1 = false;
          let _99_dt__update_hcommits_h0 = ((st).dtor_commits).plus(_dafny.ONE);
          let _100_dt__update_hcompleted_h0 = true;
          return _module.State.create_State((_97_dt__update__tmp_h19).dtor_gen, (_97_dt__update__tmp_h19).dtor_admissions, (_97_dt__update__tmp_h19).dtor_owner, (_97_dt__update__tmp_h19).dtor_phase, (_97_dt__update__tmp_h19).dtor_writer, (_97_dt__update__tmp_h19).dtor_publishes, (_97_dt__update__tmp_h19).dtor_publishedKeys, (_97_dt__update__tmp_h19).dtor_markerReason, (_97_dt__update__tmp_h19).dtor_held, (_97_dt__update__tmp_h19).dtor_receipts, (_97_dt__update__tmp_h19).dtor_secondary, (_97_dt__update__tmp_h19).dtor_refused, (_97_dt__update__tmp_h19).dtor_unretained, (_97_dt__update__tmp_h19).dtor_containment, (_97_dt__update__tmp_h19).dtor_observed, (_97_dt__update__tmp_h19).dtor_settlements, (_97_dt__update__tmp_h19).dtor_deferrals, (_97_dt__update__tmp_h19).dtor_epoch, (_97_dt__update__tmp_h19).dtor_episodeConsumed, (_97_dt__update__tmp_h19).dtor_totalConsumed, (_97_dt__update__tmp_h19).dtor_reservations, (_97_dt__update__tmp_h19).dtor_activeRun, (_97_dt__update__tmp_h19).dtor_pendingPrompt, (_97_dt__update__tmp_h19).dtor_scheduledContinuation, (_97_dt__update__tmp_h19).dtor_runningBackgroundJob, _98_dt__update_hauthorized_h1, (_97_dt__update__tmp_h19).dtor_authHolds, _100_dt__update_hcompleted_h0, _99_dt__update_hcommits_h0);
        } else {
          return st;
        }
      }
    };
    static Run(st, es) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((es).length)).isEqualTo(_dafny.ZERO)) {
          return st;
        } else {
          let _in0 = _module.__default.Next(st, (es)[_dafny.ZERO]);
          let _in1 = (es).slice(_dafny.ONE);
          st = _in0;
          es = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static Safety(st) {
      return (((((((((((((st).dtor_publishes).isEqualTo(new BigNumber(((st).dtor_publishedKeys).length))) && (((st).dtor_gen).isEqualTo((st).dtor_admissions))) && (((st).dtor_episodeConsumed).isLessThanOrEqualTo(_module.__default.EPISODE__RECOVERY__ALLOWANCE))) && (((st).dtor_totalConsumed).isLessThanOrEqualTo(_module.__default.ABSOLUTE__RECOVERY__CEILING))) && (((st).dtor_episodeConsumed).isLessThanOrEqualTo((st).dtor_totalConsumed))) && ((new BigNumber(((st).dtor_receipts).length)).isLessThanOrEqualTo(_module.__default.MAX__TERMINAL__RECEIPTS))) && ((new BigNumber(((st).dtor_secondary).length)).isLessThanOrEqualTo(_module.__default.MAX__TERMINAL__RECEIPTS))) && ((((st).dtor_receipts).Intersect((st).dtor_secondary)).equals(_dafny.Set.fromElements()))) && ((((st).dtor_observed).Intersect((st).dtor_held)).equals(_dafny.Set.fromElements()))) && (((st).dtor_settlements).isEqualTo(new BigNumber(((st).dtor_observed).length)))) && (!(((st).dtor_authorized) || ((st).dtor_completed)) || (((st).dtor_authHolds).isEqualTo(_dafny.ZERO)))) && (!((st).dtor_completed) || (!((st).dtor_authorized)));
    };
    static get MAX__TERMINAL__RECEIPTS() {
      return new BigNumber(128);
    };
    static get EPISODE__RECOVERY__ALLOWANCE() {
      return new BigNumber(2);
    };
    static get ABSOLUTE__RECOVERY__CEILING() {
      return new BigNumber(4);
    };
  };

  $module.Phase = class Phase {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Idle() {
      let $dt = new Phase(0);
      return $dt;
    }
    static create_Streaming() {
      let $dt = new Phase(1);
      return $dt;
    }
    static create_Stalled() {
      let $dt = new Phase(2);
      return $dt;
    }
    get is_Idle() { return this.$tag === 0; }
    get is_Streaming() { return this.$tag === 1; }
    get is_Stalled() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Phase.create_Idle();
      yield Phase.create_Streaming();
      yield Phase.create_Stalled();
    }
    toString() {
      if (this.$tag === 0) {
        return "Phase.Idle";
      } else if (this.$tag === 1) {
        return "Phase.Streaming";
      } else if (this.$tag === 2) {
        return "Phase.Stalled";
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
      return _module.Phase.create_Idle();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Phase.Default();
        }
      };
    }
  }

  $module.HoldReason = class HoldReason {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ActiveRun() {
      let $dt = new HoldReason(0);
      return $dt;
    }
    static create_PendingPrompt() {
      let $dt = new HoldReason(1);
      return $dt;
    }
    static create_ScheduledContinuation() {
      let $dt = new HoldReason(2);
      return $dt;
    }
    static create_TerminalObservation() {
      let $dt = new HoldReason(3);
      return $dt;
    }
    static create_BackgroundJob() {
      let $dt = new HoldReason(4);
      return $dt;
    }
    get is_ActiveRun() { return this.$tag === 0; }
    get is_PendingPrompt() { return this.$tag === 1; }
    get is_ScheduledContinuation() { return this.$tag === 2; }
    get is_TerminalObservation() { return this.$tag === 3; }
    get is_BackgroundJob() { return this.$tag === 4; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield HoldReason.create_ActiveRun();
      yield HoldReason.create_PendingPrompt();
      yield HoldReason.create_ScheduledContinuation();
      yield HoldReason.create_TerminalObservation();
      yield HoldReason.create_BackgroundJob();
    }
    toString() {
      if (this.$tag === 0) {
        return "HoldReason.ActiveRun";
      } else if (this.$tag === 1) {
        return "HoldReason.PendingPrompt";
      } else if (this.$tag === 2) {
        return "HoldReason.ScheduledContinuation";
      } else if (this.$tag === 3) {
        return "HoldReason.TerminalObservation";
      } else if (this.$tag === 4) {
        return "HoldReason.BackgroundJob";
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
      return _module.HoldReason.create_ActiveRun();
    }
    static Rtd() {
      return class {
        static get Default() {
          return HoldReason.Default();
        }
      };
    }
  }

  $module.ContainmentVerdict = class ContainmentVerdict {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Resolved() {
      let $dt = new ContainmentVerdict(0);
      return $dt;
    }
    static create_OwnerMismatch() {
      let $dt = new ContainmentVerdict(1);
      return $dt;
    }
    static create_StaleEvidence() {
      let $dt = new ContainmentVerdict(2);
      return $dt;
    }
    static create_InsufficientEvidence() {
      let $dt = new ContainmentVerdict(3);
      return $dt;
    }
    get is_Resolved() { return this.$tag === 0; }
    get is_OwnerMismatch() { return this.$tag === 1; }
    get is_StaleEvidence() { return this.$tag === 2; }
    get is_InsufficientEvidence() { return this.$tag === 3; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield ContainmentVerdict.create_Resolved();
      yield ContainmentVerdict.create_OwnerMismatch();
      yield ContainmentVerdict.create_StaleEvidence();
      yield ContainmentVerdict.create_InsufficientEvidence();
    }
    toString() {
      if (this.$tag === 0) {
        return "ContainmentVerdict.Resolved";
      } else if (this.$tag === 1) {
        return "ContainmentVerdict.OwnerMismatch";
      } else if (this.$tag === 2) {
        return "ContainmentVerdict.StaleEvidence";
      } else if (this.$tag === 3) {
        return "ContainmentVerdict.InsufficientEvidence";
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
      return _module.ContainmentVerdict.create_Resolved();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ContainmentVerdict.Default();
        }
      };
    }
  }

  $module.Deferral = class Deferral {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Deferral(inv, job) {
      let $dt = new Deferral(0);
      $dt.inv = inv;
      $dt.job = job;
      return $dt;
    }
    get is_Deferral() { return this.$tag === 0; }
    get dtor_inv() { return this.inv; }
    get dtor_job() { return this.job; }
    toString() {
      if (this.$tag === 0) {
        return "Deferral.Deferral" + "(" + _dafny.toString(this.inv) + ", " + _dafny.toString(this.job) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.inv, other.inv) && _dafny.areEqual(this.job, other.job);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Deferral.create_Deferral(_dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Deferral.Default();
        }
      };
    }
  }

  $module.Event = class Event {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Admit(newOwner) {
      let $dt = new Event(0);
      $dt.newOwner = newOwner;
      return $dt;
    }
    static create_RunEnd(actor) {
      let $dt = new Event(1);
      $dt.actor = actor;
      return $dt;
    }
    static create_PhaseWrite(writer, capturedOwner, phase) {
      let $dt = new Event(2);
      $dt.writer = writer;
      $dt.capturedOwner = capturedOwner;
      $dt.phase = phase;
      return $dt;
    }
    static create_PublishIntervention(key, capturedGen, capturedOwner, capturedEpoch, reason) {
      let $dt = new Event(3);
      $dt.key = key;
      $dt.capturedGen = capturedGen;
      $dt.capturedOwner = capturedOwner;
      $dt.capturedEpoch = capturedEpoch;
      $dt.reason = reason;
      return $dt;
    }
    static create_RegisterObligation(job) {
      let $dt = new Event(4);
      $dt.job = job;
      return $dt;
    }
    static create_RecordReceipt(job) {
      let $dt = new Event(5);
      $dt.job = job;
      return $dt;
    }
    static create_RetainUnretained(job) {
      let $dt = new Event(6);
      $dt.job = job;
      return $dt;
    }
    static create_Reserve(id, isProtected) {
      let $dt = new Event(7);
      $dt.id = id;
      $dt.isProtected = isProtected;
      return $dt;
    }
    static create_PressureEvict(id) {
      let $dt = new Event(8);
      $dt.id = id;
      return $dt;
    }
    static create_ReleaseAuthorized(id) {
      let $dt = new Event(9);
      $dt.id = id;
      return $dt;
    }
    static create_SnapshotObserve(observer, job, inv) {
      let $dt = new Event(10);
      $dt.observer = observer;
      $dt.job = job;
      $dt.inv = inv;
      return $dt;
    }
    static create_CommitHandoff(inv, job) {
      let $dt = new Event(11);
      $dt.inv = inv;
      $dt.job = job;
      return $dt;
    }
    static create_Observe(observer, job, evidenceFor) {
      let $dt = new Event(12);
      $dt.observer = observer;
      $dt.job = job;
      $dt.evidenceFor = evidenceFor;
      return $dt;
    }
    static create_RecoveryInstruction(actor) {
      let $dt = new Event(13);
      $dt.actor = actor;
      return $dt;
    }
    static create_ContainmentFail(job) {
      let $dt = new Event(14);
      $dt.job = job;
      return $dt;
    }
    static create_Reconcile(job, reqOwner, recordedOwner, pgid, origPgid) {
      let $dt = new Event(15);
      $dt.job = job;
      $dt.reqOwner = reqOwner;
      $dt.recordedOwner = recordedOwner;
      $dt.pgid = pgid;
      $dt.origPgid = origPgid;
      return $dt;
    }
    static create_Authorize(actor) {
      let $dt = new Event(16);
      $dt.actor = actor;
      return $dt;
    }
    static create_Commit(actor, capturedGen) {
      let $dt = new Event(17);
      $dt.actor = actor;
      $dt.capturedGen = capturedGen;
      return $dt;
    }
    get is_Admit() { return this.$tag === 0; }
    get is_RunEnd() { return this.$tag === 1; }
    get is_PhaseWrite() { return this.$tag === 2; }
    get is_PublishIntervention() { return this.$tag === 3; }
    get is_RegisterObligation() { return this.$tag === 4; }
    get is_RecordReceipt() { return this.$tag === 5; }
    get is_RetainUnretained() { return this.$tag === 6; }
    get is_Reserve() { return this.$tag === 7; }
    get is_PressureEvict() { return this.$tag === 8; }
    get is_ReleaseAuthorized() { return this.$tag === 9; }
    get is_SnapshotObserve() { return this.$tag === 10; }
    get is_CommitHandoff() { return this.$tag === 11; }
    get is_Observe() { return this.$tag === 12; }
    get is_RecoveryInstruction() { return this.$tag === 13; }
    get is_ContainmentFail() { return this.$tag === 14; }
    get is_Reconcile() { return this.$tag === 15; }
    get is_Authorize() { return this.$tag === 16; }
    get is_Commit() { return this.$tag === 17; }
    get dtor_newOwner() { return this.newOwner; }
    get dtor_actor() { return this.actor; }
    get dtor_writer() { return this.writer; }
    get dtor_capturedOwner() { return this.capturedOwner; }
    get dtor_phase() { return this.phase; }
    get dtor_key() { return this.key; }
    get dtor_capturedGen() { return this.capturedGen; }
    get dtor_capturedEpoch() { return this.capturedEpoch; }
    get dtor_reason() { return this.reason; }
    get dtor_job() { return this.job; }
    get dtor_id() { return this.id; }
    get dtor_isProtected() { return this.isProtected; }
    get dtor_observer() { return this.observer; }
    get dtor_inv() { return this.inv; }
    get dtor_evidenceFor() { return this.evidenceFor; }
    get dtor_reqOwner() { return this.reqOwner; }
    get dtor_recordedOwner() { return this.recordedOwner; }
    get dtor_pgid() { return this.pgid; }
    get dtor_origPgid() { return this.origPgid; }
    toString() {
      if (this.$tag === 0) {
        return "Event.Admit" + "(" + _dafny.toString(this.newOwner) + ")";
      } else if (this.$tag === 1) {
        return "Event.RunEnd" + "(" + _dafny.toString(this.actor) + ")";
      } else if (this.$tag === 2) {
        return "Event.PhaseWrite" + "(" + _dafny.toString(this.writer) + ", " + _dafny.toString(this.capturedOwner) + ", " + _dafny.toString(this.phase) + ")";
      } else if (this.$tag === 3) {
        return "Event.PublishIntervention" + "(" + _dafny.toString(this.key) + ", " + _dafny.toString(this.capturedGen) + ", " + _dafny.toString(this.capturedOwner) + ", " + _dafny.toString(this.capturedEpoch) + ", " + _dafny.toString(this.reason) + ")";
      } else if (this.$tag === 4) {
        return "Event.RegisterObligation" + "(" + _dafny.toString(this.job) + ")";
      } else if (this.$tag === 5) {
        return "Event.RecordReceipt" + "(" + _dafny.toString(this.job) + ")";
      } else if (this.$tag === 6) {
        return "Event.RetainUnretained" + "(" + _dafny.toString(this.job) + ")";
      } else if (this.$tag === 7) {
        return "Event.Reserve" + "(" + _dafny.toString(this.id) + ", " + _dafny.toString(this.isProtected) + ")";
      } else if (this.$tag === 8) {
        return "Event.PressureEvict" + "(" + _dafny.toString(this.id) + ")";
      } else if (this.$tag === 9) {
        return "Event.ReleaseAuthorized" + "(" + _dafny.toString(this.id) + ")";
      } else if (this.$tag === 10) {
        return "Event.SnapshotObserve" + "(" + _dafny.toString(this.observer) + ", " + _dafny.toString(this.job) + ", " + _dafny.toString(this.inv) + ")";
      } else if (this.$tag === 11) {
        return "Event.CommitHandoff" + "(" + _dafny.toString(this.inv) + ", " + _dafny.toString(this.job) + ")";
      } else if (this.$tag === 12) {
        return "Event.Observe" + "(" + _dafny.toString(this.observer) + ", " + _dafny.toString(this.job) + ", " + _dafny.toString(this.evidenceFor) + ")";
      } else if (this.$tag === 13) {
        return "Event.RecoveryInstruction" + "(" + _dafny.toString(this.actor) + ")";
      } else if (this.$tag === 14) {
        return "Event.ContainmentFail" + "(" + _dafny.toString(this.job) + ")";
      } else if (this.$tag === 15) {
        return "Event.Reconcile" + "(" + _dafny.toString(this.job) + ", " + _dafny.toString(this.reqOwner) + ", " + _dafny.toString(this.recordedOwner) + ", " + _dafny.toString(this.pgid) + ", " + _dafny.toString(this.origPgid) + ")";
      } else if (this.$tag === 16) {
        return "Event.Authorize" + "(" + _dafny.toString(this.actor) + ")";
      } else if (this.$tag === 17) {
        return "Event.Commit" + "(" + _dafny.toString(this.actor) + ", " + _dafny.toString(this.capturedGen) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.newOwner, other.newOwner);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.actor, other.actor);
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.writer, other.writer) && _dafny.areEqual(this.capturedOwner, other.capturedOwner) && _dafny.areEqual(this.phase, other.phase);
      } else if (this.$tag === 3) {
        return other.$tag === 3 && _dafny.areEqual(this.key, other.key) && _dafny.areEqual(this.capturedGen, other.capturedGen) && _dafny.areEqual(this.capturedOwner, other.capturedOwner) && _dafny.areEqual(this.capturedEpoch, other.capturedEpoch) && _dafny.areEqual(this.reason, other.reason);
      } else if (this.$tag === 4) {
        return other.$tag === 4 && _dafny.areEqual(this.job, other.job);
      } else if (this.$tag === 5) {
        return other.$tag === 5 && _dafny.areEqual(this.job, other.job);
      } else if (this.$tag === 6) {
        return other.$tag === 6 && _dafny.areEqual(this.job, other.job);
      } else if (this.$tag === 7) {
        return other.$tag === 7 && _dafny.areEqual(this.id, other.id) && this.isProtected === other.isProtected;
      } else if (this.$tag === 8) {
        return other.$tag === 8 && _dafny.areEqual(this.id, other.id);
      } else if (this.$tag === 9) {
        return other.$tag === 9 && _dafny.areEqual(this.id, other.id);
      } else if (this.$tag === 10) {
        return other.$tag === 10 && _dafny.areEqual(this.observer, other.observer) && _dafny.areEqual(this.job, other.job) && _dafny.areEqual(this.inv, other.inv);
      } else if (this.$tag === 11) {
        return other.$tag === 11 && _dafny.areEqual(this.inv, other.inv) && _dafny.areEqual(this.job, other.job);
      } else if (this.$tag === 12) {
        return other.$tag === 12 && _dafny.areEqual(this.observer, other.observer) && _dafny.areEqual(this.job, other.job) && _dafny.areEqual(this.evidenceFor, other.evidenceFor);
      } else if (this.$tag === 13) {
        return other.$tag === 13 && _dafny.areEqual(this.actor, other.actor);
      } else if (this.$tag === 14) {
        return other.$tag === 14 && _dafny.areEqual(this.job, other.job);
      } else if (this.$tag === 15) {
        return other.$tag === 15 && _dafny.areEqual(this.job, other.job) && _dafny.areEqual(this.reqOwner, other.reqOwner) && _dafny.areEqual(this.recordedOwner, other.recordedOwner) && _dafny.areEqual(this.pgid, other.pgid) && _dafny.areEqual(this.origPgid, other.origPgid);
      } else if (this.$tag === 16) {
        return other.$tag === 16 && _dafny.areEqual(this.actor, other.actor);
      } else if (this.$tag === 17) {
        return other.$tag === 17 && _dafny.areEqual(this.actor, other.actor) && _dafny.areEqual(this.capturedGen, other.capturedGen);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Event.create_Admit(_dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Event.Default();
        }
      };
    }
  }

  $module.State = class State {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_State(gen, admissions, owner, phase, writer, publishes, publishedKeys, markerReason, held, receipts, secondary, refused, unretained, containment, observed, settlements, deferrals, epoch, episodeConsumed, totalConsumed, reservations, activeRun, pendingPrompt, scheduledContinuation, runningBackgroundJob, authorized, authHolds, completed, commits) {
      let $dt = new State(0);
      $dt.gen = gen;
      $dt.admissions = admissions;
      $dt.owner = owner;
      $dt.phase = phase;
      $dt.writer = writer;
      $dt.publishes = publishes;
      $dt.publishedKeys = publishedKeys;
      $dt.markerReason = markerReason;
      $dt.held = held;
      $dt.receipts = receipts;
      $dt.secondary = secondary;
      $dt.refused = refused;
      $dt.unretained = unretained;
      $dt.containment = containment;
      $dt.observed = observed;
      $dt.settlements = settlements;
      $dt.deferrals = deferrals;
      $dt.epoch = epoch;
      $dt.episodeConsumed = episodeConsumed;
      $dt.totalConsumed = totalConsumed;
      $dt.reservations = reservations;
      $dt.activeRun = activeRun;
      $dt.pendingPrompt = pendingPrompt;
      $dt.scheduledContinuation = scheduledContinuation;
      $dt.runningBackgroundJob = runningBackgroundJob;
      $dt.authorized = authorized;
      $dt.authHolds = authHolds;
      $dt.completed = completed;
      $dt.commits = commits;
      return $dt;
    }
    get is_State() { return this.$tag === 0; }
    get dtor_gen() { return this.gen; }
    get dtor_admissions() { return this.admissions; }
    get dtor_owner() { return this.owner; }
    get dtor_phase() { return this.phase; }
    get dtor_writer() { return this.writer; }
    get dtor_publishes() { return this.publishes; }
    get dtor_publishedKeys() { return this.publishedKeys; }
    get dtor_markerReason() { return this.markerReason; }
    get dtor_held() { return this.held; }
    get dtor_receipts() { return this.receipts; }
    get dtor_secondary() { return this.secondary; }
    get dtor_refused() { return this.refused; }
    get dtor_unretained() { return this.unretained; }
    get dtor_containment() { return this.containment; }
    get dtor_observed() { return this.observed; }
    get dtor_settlements() { return this.settlements; }
    get dtor_deferrals() { return this.deferrals; }
    get dtor_epoch() { return this.epoch; }
    get dtor_episodeConsumed() { return this.episodeConsumed; }
    get dtor_totalConsumed() { return this.totalConsumed; }
    get dtor_reservations() { return this.reservations; }
    get dtor_activeRun() { return this.activeRun; }
    get dtor_pendingPrompt() { return this.pendingPrompt; }
    get dtor_scheduledContinuation() { return this.scheduledContinuation; }
    get dtor_runningBackgroundJob() { return this.runningBackgroundJob; }
    get dtor_authorized() { return this.authorized; }
    get dtor_authHolds() { return this.authHolds; }
    get dtor_completed() { return this.completed; }
    get dtor_commits() { return this.commits; }
    toString() {
      if (this.$tag === 0) {
        return "State.State" + "(" + _dafny.toString(this.gen) + ", " + _dafny.toString(this.admissions) + ", " + _dafny.toString(this.owner) + ", " + _dafny.toString(this.phase) + ", " + _dafny.toString(this.writer) + ", " + _dafny.toString(this.publishes) + ", " + _dafny.toString(this.publishedKeys) + ", " + _dafny.toString(this.markerReason) + ", " + _dafny.toString(this.held) + ", " + _dafny.toString(this.receipts) + ", " + _dafny.toString(this.secondary) + ", " + _dafny.toString(this.refused) + ", " + _dafny.toString(this.unretained) + ", " + _dafny.toString(this.containment) + ", " + _dafny.toString(this.observed) + ", " + _dafny.toString(this.settlements) + ", " + _dafny.toString(this.deferrals) + ", " + _dafny.toString(this.epoch) + ", " + _dafny.toString(this.episodeConsumed) + ", " + _dafny.toString(this.totalConsumed) + ", " + _dafny.toString(this.reservations) + ", " + _dafny.toString(this.activeRun) + ", " + _dafny.toString(this.pendingPrompt) + ", " + _dafny.toString(this.scheduledContinuation) + ", " + _dafny.toString(this.runningBackgroundJob) + ", " + _dafny.toString(this.authorized) + ", " + _dafny.toString(this.authHolds) + ", " + _dafny.toString(this.completed) + ", " + _dafny.toString(this.commits) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.gen, other.gen) && _dafny.areEqual(this.admissions, other.admissions) && _dafny.areEqual(this.owner, other.owner) && _dafny.areEqual(this.phase, other.phase) && _dafny.areEqual(this.writer, other.writer) && _dafny.areEqual(this.publishes, other.publishes) && _dafny.areEqual(this.publishedKeys, other.publishedKeys) && _dafny.areEqual(this.markerReason, other.markerReason) && _dafny.areEqual(this.held, other.held) && _dafny.areEqual(this.receipts, other.receipts) && _dafny.areEqual(this.secondary, other.secondary) && _dafny.areEqual(this.refused, other.refused) && _dafny.areEqual(this.unretained, other.unretained) && _dafny.areEqual(this.containment, other.containment) && _dafny.areEqual(this.observed, other.observed) && _dafny.areEqual(this.settlements, other.settlements) && _dafny.areEqual(this.deferrals, other.deferrals) && _dafny.areEqual(this.epoch, other.epoch) && _dafny.areEqual(this.episodeConsumed, other.episodeConsumed) && _dafny.areEqual(this.totalConsumed, other.totalConsumed) && _dafny.areEqual(this.reservations, other.reservations) && this.activeRun === other.activeRun && this.pendingPrompt === other.pendingPrompt && this.scheduledContinuation === other.scheduledContinuation && this.runningBackgroundJob === other.runningBackgroundJob && this.authorized === other.authorized && _dafny.areEqual(this.authHolds, other.authHolds) && this.completed === other.completed && _dafny.areEqual(this.commits, other.commits);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.State.create_State(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO, _module.Phase.Default(), _dafny.ZERO, _dafny.ZERO, _dafny.Set.Empty, _dafny.ZERO, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.Set.Empty, _dafny.ZERO, _dafny.Set.Empty, _dafny.ZERO, _dafny.ZERO, _dafny.ZERO, _dafny.Map.Empty, false, false, false, false, false, _dafny.ZERO, false, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return State.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
