// Dafny program twl-tl01.oracle-harness.dfy compiled into JavaScript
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
    static BoolTag(b) {
      if (b) {
        return _dafny.Seq.UnicodeFromString("true");
      } else {
        return _dafny.Seq.UnicodeFromString("false");
      }
    };
    static ReqTag(r) {
      let _source0 = r;
      {
        if (_source0.is_Required) {
          return _dafny.Seq.UnicodeFromString("required");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("not_required");
      }
    };
    static ObservTag(o) {
      let _source0 = o;
      {
        if (_source0.is_OPass) {
          return _dafny.Seq.UnicodeFromString("pass");
        }
      }
      {
        if (_source0.is_OFail) {
          return _dafny.Seq.UnicodeFromString("fail");
        }
      }
      {
        if (_source0.is_OPending) {
          return _dafny.Seq.UnicodeFromString("pending");
        }
      }
      {
        if (_source0.is_OUnavailable) {
          return _dafny.Seq.UnicodeFromString("unavailable");
        }
      }
      {
        if (_source0.is_ONoObservation) {
          return _dafny.Seq.UnicodeFromString("none");
        }
      }
      {
        if (_source0.is_OAttested) {
          return _dafny.Seq.UnicodeFromString("attested");
        }
      }
      {
        if (_source0.is_OStale) {
          return _dafny.Seq.UnicodeFromString("stale");
        }
      }
      {
        if (_source0.is_OWrongSubject) {
          return _dafny.Seq.UnicodeFromString("wrong_subject");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("untrusted");
      }
    };
    static DecisionTag(d) {
      let _source0 = d;
      {
        if (_source0.is_Incumbent) {
          return _dafny.Seq.UnicodeFromString("incumbent");
        }
      }
      {
        if (_source0.is_Continue) {
          return _dafny.Seq.UnicodeFromString("continue");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("terminate");
      }
    };
    static DecisionReason(d) {
      let _source0 = d;
      {
        if (_source0.is_Incumbent) {
          return _dafny.Seq.UnicodeFromString("");
        }
      }
      {
        if (_source0.is_Continue) {
          let _0_r = (_source0).reason;
          return _0_r;
        }
      }
      {
        let _1_r = (_source0).reason;
        return _1_r;
      }
    };
    static RowKey(w) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("hold="), _module.__default.BoolTag((w).dtor_holdMarker)), _dafny.Seq.UnicodeFromString(";req=")), _module.__default.ReqTag((w).dtor_requirement)), _dafny.Seq.UnicodeFromString(";exec=")), _module.__default.BoolTag((w).dtor_executorRegistered)), _dafny.Seq.UnicodeFromString(";route=")), _module.__default.BoolTag((w).dtor_route)), _dafny.Seq.UnicodeFromString(";obs=")), _module.__default.ObservTag((w).dtor_observ)), _dafny.Seq.UnicodeFromString(";unk=")), _module.__default.BoolTag((w).dtor_recoveryUnknown));
    };
    static Main(__noArgsParameter) {
      let _0_bools;
      _0_bools = _dafny.Seq.of(false, true);
      let _1_reqs;
      _1_reqs = _dafny.Seq.of(_module.Requirement.create_Required(), _module.Requirement.create_NotRequired());
      let _2_obss;
      _2_obss = _dafny.Seq.of(_module.Observ.create_OPass(), _module.Observ.create_OFail(), _module.Observ.create_OPending(), _module.Observ.create_OUnavailable(), _module.Observ.create_ONoObservation(), _module.Observ.create_OAttested(), _module.Observ.create_OStale(), _module.Observ.create_OWrongSubject(), _module.Observ.create_OUntrusted());
      let _3_count;
      _3_count = _dafny.ZERO;
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01_ROWS_BEGIN\n")).toVerbatimString(false));
      let _hi0 = new BigNumber((_0_bools).length);
      for (let _4_i = _dafny.ZERO; _4_i.isLessThan(_hi0); _4_i = _4_i.plus(_dafny.ONE)) {
        let _hi1 = new BigNumber((_1_reqs).length);
        for (let _5_j = _dafny.ZERO; _5_j.isLessThan(_hi1); _5_j = _5_j.plus(_dafny.ONE)) {
          let _hi2 = new BigNumber((_0_bools).length);
          for (let _6_k = _dafny.ZERO; _6_k.isLessThan(_hi2); _6_k = _6_k.plus(_dafny.ONE)) {
            let _hi3 = new BigNumber((_0_bools).length);
            for (let _7_l = _dafny.ZERO; _7_l.isLessThan(_hi3); _7_l = _7_l.plus(_dafny.ONE)) {
              let _hi4 = new BigNumber((_2_obss).length);
              for (let _8_m = _dafny.ZERO; _8_m.isLessThan(_hi4); _8_m = _8_m.plus(_dafny.ONE)) {
                let _hi5 = new BigNumber((_0_bools).length);
                for (let _9_n = _dafny.ZERO; _9_n.isLessThan(_hi5); _9_n = _9_n.plus(_dafny.ONE)) {
                  let _10_w;
                  _10_w = _module.World.create_World((_0_bools)[_4_i], (_1_reqs)[_5_j], (_0_bools)[_6_k], (_0_bools)[_7_l], (_2_obss)[_8_m], (_0_bools)[_9_n]);
                  let _11_d;
                  _11_d = _module.__default.Decide(_10_w);
                  process.stdout.write((_dafny.Seq.UnicodeFromString("TL01|")).toVerbatimString(false));
                  process.stdout.write((_module.__default.RowKey(_10_w)).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|decision=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.DecisionTag(_11_d)).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|reason=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.DecisionReason(_11_d)).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|producer=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.BoolTag(_module.__default.ProducerAvailable(_10_w))).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|pending=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.BoolTag(_module.__default.PendingObserved(_10_w))).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|repair=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.BoolTag(_module.__default.RepairAvailable(_10_w))).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|wellformed=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.BoolTag(_module.__default.WellFormed(_10_w))).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("|deadend=")).toVerbatimString(false));
                  process.stdout.write((_module.__default.BoolTag(_module.__default.IsKnownDeadEnd(_10_w))).toVerbatimString(false));
                  process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
                  _3_count = (_3_count).plus(_dafny.ONE);
                }
              }
            }
          }
        }
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01_TOTAL=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_3_count));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01_ROWS_END\n")).toVerbatimString(false));
      _module.__default.AdmissionRows();
      return;
    }
    static OccTag(o) {
      let _source0 = o;
      {
        if (_source0.is_Fresh) {
          return _dafny.Seq.UnicodeFromString("fresh");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("restore");
      }
    };
    static AdmissionTag(a) {
      let _source0 = a;
      {
        if (_source0.is_Admitted) {
          return _dafny.Seq.UnicodeFromString("admitted");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("refused_fresh_unroutable");
      }
    };
    static StageTag(s) {
      let _source0 = s;
      {
        if (_source0.is_RefusedBeforeDispatch) {
          return _dafny.Seq.UnicodeFromString("refused_before_dispatch");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("dispatched");
      }
    };
    static AdmissionRowKey(o, r, f) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("occ="), _module.__default.OccTag(o)), _dafny.Seq.UnicodeFromString(";req=")), _module.__default.ReqTag(r)), _dafny.Seq.UnicodeFromString(";exec=")), _module.__default.BoolTag((f).dtor_executorPresent)), _dafny.Seq.UnicodeFromString(";ws=")), _module.__default.BoolTag((f).dtor_workspaceAuthorized)), _dafny.Seq.UnicodeFromString(";demo=")), _module.__default.BoolTag((f).dtor_demonstrationAuthorized)), _dafny.Seq.UnicodeFromString(";local=")), _module.__default.BoolTag((f).dtor_localContractAuthorized)), _dafny.Seq.UnicodeFromString(";retexec=")), _module.__default.BoolTag((f).dtor_executorRetained)), _dafny.Seq.UnicodeFromString(";retws=")), _module.__default.BoolTag((f).dtor_workspaceRetained));
    };
    static AdmissionReason(o, r, f) {
      if (_dafny.areEqual(_module.__default.Admit(o, r, f), _module.Admission.create_RefusedFreshUnroutable())) {
        return _module.__default.FreshUnroutableReason;
      } else {
        return _dafny.Seq.UnicodeFromString("");
      }
    };
    static AdmissionRows() {
      let _0_bools;
      _0_bools = _dafny.Seq.of(false, true);
      let _1_occs;
      _1_occs = _dafny.Seq.of(_module.Occurrence.create_Fresh(), _module.Occurrence.create_Restore());
      let _2_reqs;
      _2_reqs = _dafny.Seq.of(_module.Requirement.create_Required(), _module.Requirement.create_NotRequired());
      let _3_count;
      _3_count = _dafny.ZERO;
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01C2_ROWS_BEGIN\n")).toVerbatimString(false));
      let _hi0 = new BigNumber((_1_occs).length);
      for (let _4_a = _dafny.ZERO; _4_a.isLessThan(_hi0); _4_a = _4_a.plus(_dafny.ONE)) {
        let _hi1 = new BigNumber((_2_reqs).length);
        for (let _5_b = _dafny.ZERO; _5_b.isLessThan(_hi1); _5_b = _5_b.plus(_dafny.ONE)) {
          let _hi2 = new BigNumber((_0_bools).length);
          for (let _6_c = _dafny.ZERO; _6_c.isLessThan(_hi2); _6_c = _6_c.plus(_dafny.ONE)) {
            let _hi3 = new BigNumber((_0_bools).length);
            for (let _7_d = _dafny.ZERO; _7_d.isLessThan(_hi3); _7_d = _7_d.plus(_dafny.ONE)) {
              let _hi4 = new BigNumber((_0_bools).length);
              for (let _8_e = _dafny.ZERO; _8_e.isLessThan(_hi4); _8_e = _8_e.plus(_dafny.ONE)) {
                let _hi5 = new BigNumber((_0_bools).length);
                for (let _9_g = _dafny.ZERO; _9_g.isLessThan(_hi5); _9_g = _9_g.plus(_dafny.ONE)) {
                  let _hi6 = new BigNumber((_0_bools).length);
                  for (let _10_rx = _dafny.ZERO; _10_rx.isLessThan(_hi6); _10_rx = _10_rx.plus(_dafny.ONE)) {
                    let _hi7 = new BigNumber((_0_bools).length);
                    for (let _11_rw = _dafny.ZERO; _11_rw.isLessThan(_hi7); _11_rw = _11_rw.plus(_dafny.ONE)) {
                      let _12_f;
                      _12_f = _module.RouteFacts.create_RouteFacts((_0_bools)[_6_c], (_0_bools)[_7_d], (_0_bools)[_8_e], (_0_bools)[_9_g], (_0_bools)[_10_rx], (_0_bools)[_11_rw]);
                      if (_module.__default.AdmissionDomainWellFormed((_1_occs)[_4_a], (_2_reqs)[_5_b], _12_f)) {
                        let _13_adm;
                        _13_adm = _module.__default.Admit((_1_occs)[_4_a], (_2_reqs)[_5_b], _12_f);
                        process.stdout.write((_dafny.Seq.UnicodeFromString("TL01C2|")).toVerbatimString(false));
                        process.stdout.write((_module.__default.AdmissionRowKey((_1_occs)[_4_a], (_2_reqs)[_5_b], _12_f)).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("|route=")).toVerbatimString(false));
                        process.stdout.write((_module.__default.BoolTag(_module.__default.RouteEstablishable((_2_reqs)[_5_b], _12_f))).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("|admission=")).toVerbatimString(false));
                        process.stdout.write((_module.__default.AdmissionTag(_13_adm)).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("|stage=")).toVerbatimString(false));
                        process.stdout.write((_module.__default.StageTag(_module.__default.StageAfter((_1_occs)[_4_a], (_2_reqs)[_5_b], _12_f))).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("|reason=")).toVerbatimString(false));
                        process.stdout.write((_module.__default.AdmissionReason((_1_occs)[_4_a], (_2_reqs)[_5_b], _12_f)).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("|requirement_after=")).toVerbatimString(false));
                        process.stdout.write((_module.__default.ReqTag(_module.__default.RequirementAfter((_2_reqs)[_5_b], _13_adm))).toVerbatimString(false));
                        process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
                        _3_count = (_3_count).plus(_dafny.ONE);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01C2_TOTAL=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_3_count));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("TL01C2_ROWS_END\n")).toVerbatimString(false));
      return;
    }
    static Observe(w) {
      if (!_dafny.areEqual((w).dtor_requirement, _module.Requirement.create_Required())) {
        return _module.RecoveryObservation.create_NoRecovery();
      } else if (!((w).dtor_executorRegistered)) {
        return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(false, false, false));
      } else {
        return _module.__default.ObserveBranch((w).dtor_observ, (w).dtor_route);
      }
    };
    static ObserveBranch(o, ra) {
      let _source0 = o;
      {
        if (_source0.is_OPass) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(false, false, false));
        }
      }
      {
        if (_source0.is_OFail) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
        }
      }
      {
        if (_source0.is_OPending) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, true, false));
        }
      }
      {
        if (_source0.is_OUnavailable) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, false));
        }
      }
      {
        if (_source0.is_ONoObservation) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
        }
      }
      {
        if (_source0.is_OAttested) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
        }
      }
      {
        if (_source0.is_OStale) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
        }
      }
      {
        if (_source0.is_OWrongSubject) {
          return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
        }
      }
      {
        return _module.RecoveryObservation.create_Observed(_module.Recovery.create_Recovery(ra, false, ra));
      }
    };
    static DecideQualification(o) {
      let _source0 = o;
      {
        if (_source0.is_NoRecovery) {
          return _module.Decision.create_Continue(_dafny.Seq.UnicodeFromString("qualification_recovery_unknown"));
        }
      }
      {
        let _0_r = (_source0).recovery;
        if ((_0_r).dtor_producerAvailable) {
          return _module.Decision.create_Continue(_dafny.Seq.UnicodeFromString("qualification_producer_available"));
        } else if ((_0_r).dtor_verificationPending) {
          return _module.Decision.create_Continue(_dafny.Seq.UnicodeFromString("qualification_verification_pending"));
        } else if ((_0_r).dtor_repairAvailable) {
          return _module.Decision.create_Continue(_dafny.Seq.UnicodeFromString("qualification_repair_available"));
        } else {
          return _module.Decision.create_Terminate(_module.__default.DeadEndReason);
        }
      }
    };
    static Decide(w) {
      if (_dafny.areEqual((w).dtor_observ, _module.Observ.create_OPass())) {
        return _module.Decision.create_Incumbent();
      } else if (!((w).dtor_holdMarker)) {
        return _module.Decision.create_Incumbent();
      } else if ((w).dtor_recoveryUnknown) {
        return _module.Decision.create_Continue(_dafny.Seq.UnicodeFromString("qualification_recovery_unknown"));
      } else {
        return _module.__default.DecideQualification(_module.__default.Observe(w));
      }
    };
    static ProducerAvailable(w) {
      let _source0 = _module.__default.Observe(w);
      {
        if (_source0.is_Observed) {
          let _0_r = (_source0).recovery;
          return (_0_r).dtor_producerAvailable;
        }
      }
      {
        return false;
      }
    };
    static PendingObserved(w) {
      let _source0 = _module.__default.Observe(w);
      {
        if (_source0.is_Observed) {
          let _0_r = (_source0).recovery;
          return (_0_r).dtor_verificationPending;
        }
      }
      {
        return false;
      }
    };
    static RepairAvailable(w) {
      let _source0 = _module.__default.Observe(w);
      {
        if (_source0.is_Observed) {
          let _0_r = (_source0).recovery;
          return (_0_r).dtor_repairAvailable;
        }
      }
      {
        return false;
      }
    };
    static WellFormed(w) {
      return ((!((w).dtor_holdMarker) || ((_dafny.areEqual((w).dtor_requirement, _module.Requirement.create_Required())) && (!_dafny.areEqual((w).dtor_observ, _module.Observ.create_OPass())))) && (!((w).dtor_route) || ((w).dtor_executorRegistered))) && (!(_dafny.areEqual((w).dtor_observ, _module.Observ.create_OPending())) || ((w).dtor_executorRegistered));
    };
    static IsKnownDeadEnd(w) {
      return ((((((w).dtor_holdMarker) && (_dafny.areEqual((w).dtor_requirement, _module.Requirement.create_Required()))) && (!((w).dtor_recoveryUnknown))) && (!((w).dtor_route))) && (!_dafny.areEqual((w).dtor_observ, _module.Observ.create_OPass()))) && (!_dafny.areEqual((w).dtor_observ, _module.Observ.create_OPending()));
    };
    static PositiveObservation(o) {
      return _dafny.areEqual(o, _module.Observ.create_OPass());
    };
    static QualifiedSuccessAuthorized(w) {
      return _module.__default.PositiveObservation((w).dtor_observ);
    };
    static StopIsApplied(a) {
      return _dafny.areEqual(a, _module.StopAuthority.create_AppliedCurrent());
    };
    static OutcomeOf(w) {
      let _source0 = _module.__default.Decide(w);
      {
        if (_source0.is_Terminate) {
          return _module.TerminalOutcome.create_UnsuccessfulStop();
        }
      }
      {
        return _module.TerminalOutcome.create_NoTerminal();
      }
    };
    static NextState(w, s) {
      let _source0 = s;
      {
        if (_source0.is_AtCompletionRejection) {
          if ((_module.__default.Decide(w)).is_Terminate) {
            return _module.RunState.create_StopIssued();
          } else {
            return _module.RunState.create_AtCompletionRejection();
          }
        }
      }
      {
        if (_source0.is_StopIssued) {
          return _module.RunState.create_RunEndedUnsuccessful();
        }
      }
      {
        return _module.RunState.create_RunEndedUnsuccessful();
      }
    };
    static DeadEndRank(s) {
      let _source0 = s;
      {
        if (_source0.is_AtCompletionRejection) {
          return new BigNumber(2);
        }
      }
      {
        if (_source0.is_StopIssued) {
          return _dafny.ONE;
        }
      }
      {
        return _dafny.ZERO;
      }
    };
    static DecideWithTelemetry(w, t) {
      return _module.__default.Decide(w);
    };
    static EffectiveExecutor(f) {
      return ((f).dtor_executorPresent) || ((f).dtor_executorRetained);
    };
    static EffectiveWorkspace(f) {
      return ((f).dtor_workspaceRetained) || (((f).dtor_workspaceAuthorized) && ((f).dtor_executorPresent));
    };
    static DemonstrationRecorded(r, f) {
      return (((_dafny.areEqual(r, _module.Requirement.create_Required())) && ((f).dtor_demonstrationAuthorized)) && ((f).dtor_executorPresent)) && ((f).dtor_workspaceAuthorized);
    };
    static RouteFactsWellFormed(f) {
      return (!((f).dtor_workspaceRetained)) || ((f).dtor_executorRetained);
    };
    static AdmissionDomainWellFormed(o, r, f) {
      return ((_module.__default.RouteFactsWellFormed(f)) && (!(_dafny.areEqual(o, _module.Occurrence.create_Fresh())) || ((!((f).dtor_executorRetained)) && (!((f).dtor_workspaceRetained))))) && (!((_dafny.areEqual(o, _module.Occurrence.create_Restore())) && (_dafny.areEqual(r, _module.Requirement.create_Required()))) || (((f).dtor_executorRetained) === ((f).dtor_workspaceRetained)));
    };
    static RouteEstablishable(r, f) {
      return ((_module.__default.EffectiveExecutor(f)) && (_module.__default.EffectiveWorkspace(f))) && ((_module.__default.DemonstrationRecorded(r, f)) || ((f).dtor_localContractAuthorized));
    };
    static Admit(o, r, f) {
      if (((_dafny.areEqual(o, _module.Occurrence.create_Fresh())) && (_dafny.areEqual(r, _module.Requirement.create_Required()))) && (!(_module.__default.RouteEstablishable(r, f)))) {
        return _module.Admission.create_RefusedFreshUnroutable();
      } else {
        return _module.Admission.create_Admitted();
      }
    };
    static RequirementAfter(r, a) {
      return r;
    };
    static StageAfter(o, r, f) {
      if (_dafny.areEqual(_module.__default.Admit(o, r, f), _module.Admission.create_RefusedFreshUnroutable())) {
        return _module.AdmissionStage.create_RefusedBeforeDispatch();
      } else {
        return _module.AdmissionStage.create_Dispatched();
      }
    };
    static get DeadEndReason() {
      return _dafny.Seq.UnicodeFromString("twl_qualification_unproven:executable_qualification_unproven");
    };
    static get FreshUnroutableReason() {
      return _dafny.Seq.UnicodeFromString("executable_qualification_required_without_applicable_authorized_route");
    };
  };

  $module.Requirement = class Requirement {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Required() {
      let $dt = new Requirement(0);
      return $dt;
    }
    static create_NotRequired() {
      let $dt = new Requirement(1);
      return $dt;
    }
    get is_Required() { return this.$tag === 0; }
    get is_NotRequired() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Requirement.create_Required();
      yield Requirement.create_NotRequired();
    }
    toString() {
      if (this.$tag === 0) {
        return "Requirement.Required";
      } else if (this.$tag === 1) {
        return "Requirement.NotRequired";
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
      return _module.Requirement.create_Required();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Requirement.Default();
        }
      };
    }
  }

  $module.Observ = class Observ {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_OPass() {
      let $dt = new Observ(0);
      return $dt;
    }
    static create_OFail() {
      let $dt = new Observ(1);
      return $dt;
    }
    static create_OPending() {
      let $dt = new Observ(2);
      return $dt;
    }
    static create_OUnavailable() {
      let $dt = new Observ(3);
      return $dt;
    }
    static create_ONoObservation() {
      let $dt = new Observ(4);
      return $dt;
    }
    static create_OAttested() {
      let $dt = new Observ(5);
      return $dt;
    }
    static create_OStale() {
      let $dt = new Observ(6);
      return $dt;
    }
    static create_OWrongSubject() {
      let $dt = new Observ(7);
      return $dt;
    }
    static create_OUntrusted() {
      let $dt = new Observ(8);
      return $dt;
    }
    get is_OPass() { return this.$tag === 0; }
    get is_OFail() { return this.$tag === 1; }
    get is_OPending() { return this.$tag === 2; }
    get is_OUnavailable() { return this.$tag === 3; }
    get is_ONoObservation() { return this.$tag === 4; }
    get is_OAttested() { return this.$tag === 5; }
    get is_OStale() { return this.$tag === 6; }
    get is_OWrongSubject() { return this.$tag === 7; }
    get is_OUntrusted() { return this.$tag === 8; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Observ.create_OPass();
      yield Observ.create_OFail();
      yield Observ.create_OPending();
      yield Observ.create_OUnavailable();
      yield Observ.create_ONoObservation();
      yield Observ.create_OAttested();
      yield Observ.create_OStale();
      yield Observ.create_OWrongSubject();
      yield Observ.create_OUntrusted();
    }
    toString() {
      if (this.$tag === 0) {
        return "Observ.OPass";
      } else if (this.$tag === 1) {
        return "Observ.OFail";
      } else if (this.$tag === 2) {
        return "Observ.OPending";
      } else if (this.$tag === 3) {
        return "Observ.OUnavailable";
      } else if (this.$tag === 4) {
        return "Observ.ONoObservation";
      } else if (this.$tag === 5) {
        return "Observ.OAttested";
      } else if (this.$tag === 6) {
        return "Observ.OStale";
      } else if (this.$tag === 7) {
        return "Observ.OWrongSubject";
      } else if (this.$tag === 8) {
        return "Observ.OUntrusted";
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
      } else if (this.$tag === 5) {
        return other.$tag === 5;
      } else if (this.$tag === 6) {
        return other.$tag === 6;
      } else if (this.$tag === 7) {
        return other.$tag === 7;
      } else if (this.$tag === 8) {
        return other.$tag === 8;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Observ.create_OPass();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Observ.Default();
        }
      };
    }
  }

  $module.Recovery = class Recovery {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Recovery(producerAvailable, verificationPending, repairAvailable) {
      let $dt = new Recovery(0);
      $dt.producerAvailable = producerAvailable;
      $dt.verificationPending = verificationPending;
      $dt.repairAvailable = repairAvailable;
      return $dt;
    }
    get is_Recovery() { return this.$tag === 0; }
    get dtor_producerAvailable() { return this.producerAvailable; }
    get dtor_verificationPending() { return this.verificationPending; }
    get dtor_repairAvailable() { return this.repairAvailable; }
    toString() {
      if (this.$tag === 0) {
        return "Recovery.Recovery" + "(" + _dafny.toString(this.producerAvailable) + ", " + _dafny.toString(this.verificationPending) + ", " + _dafny.toString(this.repairAvailable) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.producerAvailable === other.producerAvailable && this.verificationPending === other.verificationPending && this.repairAvailable === other.repairAvailable;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Recovery.create_Recovery(false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Recovery.Default();
        }
      };
    }
  }

  $module.RecoveryObservation = class RecoveryObservation {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoRecovery() {
      let $dt = new RecoveryObservation(0);
      return $dt;
    }
    static create_Observed(recovery) {
      let $dt = new RecoveryObservation(1);
      $dt.recovery = recovery;
      return $dt;
    }
    get is_NoRecovery() { return this.$tag === 0; }
    get is_Observed() { return this.$tag === 1; }
    get dtor_recovery() { return this.recovery; }
    toString() {
      if (this.$tag === 0) {
        return "RecoveryObservation.NoRecovery";
      } else if (this.$tag === 1) {
        return "RecoveryObservation.Observed" + "(" + _dafny.toString(this.recovery) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.recovery, other.recovery);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.RecoveryObservation.create_NoRecovery();
    }
    static Rtd() {
      return class {
        static get Default() {
          return RecoveryObservation.Default();
        }
      };
    }
  }

  $module.Decision = class Decision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Incumbent() {
      let $dt = new Decision(0);
      return $dt;
    }
    static create_Continue(reason) {
      let $dt = new Decision(1);
      $dt.reason = reason;
      return $dt;
    }
    static create_Terminate(reason) {
      let $dt = new Decision(2);
      $dt.reason = reason;
      return $dt;
    }
    get is_Incumbent() { return this.$tag === 0; }
    get is_Continue() { return this.$tag === 1; }
    get is_Terminate() { return this.$tag === 2; }
    get dtor_reason() { return this.reason; }
    toString() {
      if (this.$tag === 0) {
        return "Decision.Incumbent";
      } else if (this.$tag === 1) {
        return "Decision.Continue" + "(" + this.reason.toVerbatimString(true) + ")";
      } else if (this.$tag === 2) {
        return "Decision.Terminate" + "(" + this.reason.toVerbatimString(true) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.reason, other.reason);
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.reason, other.reason);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Decision.create_Incumbent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Decision.Default();
        }
      };
    }
  }

  $module.World = class World {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_World(holdMarker, requirement, executorRegistered, route, observ, recoveryUnknown) {
      let $dt = new World(0);
      $dt.holdMarker = holdMarker;
      $dt.requirement = requirement;
      $dt.executorRegistered = executorRegistered;
      $dt.route = route;
      $dt.observ = observ;
      $dt.recoveryUnknown = recoveryUnknown;
      return $dt;
    }
    get is_World() { return this.$tag === 0; }
    get dtor_holdMarker() { return this.holdMarker; }
    get dtor_requirement() { return this.requirement; }
    get dtor_executorRegistered() { return this.executorRegistered; }
    get dtor_route() { return this.route; }
    get dtor_observ() { return this.observ; }
    get dtor_recoveryUnknown() { return this.recoveryUnknown; }
    toString() {
      if (this.$tag === 0) {
        return "World.World" + "(" + _dafny.toString(this.holdMarker) + ", " + _dafny.toString(this.requirement) + ", " + _dafny.toString(this.executorRegistered) + ", " + _dafny.toString(this.route) + ", " + _dafny.toString(this.observ) + ", " + _dafny.toString(this.recoveryUnknown) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.holdMarker === other.holdMarker && _dafny.areEqual(this.requirement, other.requirement) && this.executorRegistered === other.executorRegistered && this.route === other.route && _dafny.areEqual(this.observ, other.observ) && this.recoveryUnknown === other.recoveryUnknown;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.World.create_World(false, _module.Requirement.Default(), false, false, _module.Observ.Default(), false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return World.Default();
        }
      };
    }
  }

  $module.StopAuthority = class StopAuthority {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AppliedCurrent() {
      let $dt = new StopAuthority(0);
      return $dt;
    }
    static create_RequestedOnly() {
      let $dt = new StopAuthority(1);
      return $dt;
    }
    static create_StaleOccurrence() {
      let $dt = new StopAuthority(2);
      return $dt;
    }
    get is_AppliedCurrent() { return this.$tag === 0; }
    get is_RequestedOnly() { return this.$tag === 1; }
    get is_StaleOccurrence() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield StopAuthority.create_AppliedCurrent();
      yield StopAuthority.create_RequestedOnly();
      yield StopAuthority.create_StaleOccurrence();
    }
    toString() {
      if (this.$tag === 0) {
        return "StopAuthority.AppliedCurrent";
      } else if (this.$tag === 1) {
        return "StopAuthority.RequestedOnly";
      } else if (this.$tag === 2) {
        return "StopAuthority.StaleOccurrence";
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
      return _module.StopAuthority.create_AppliedCurrent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return StopAuthority.Default();
        }
      };
    }
  }

  $module.TerminalOutcome = class TerminalOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_UnsuccessfulStop() {
      let $dt = new TerminalOutcome(0);
      return $dt;
    }
    static create_QualifiedSuccess() {
      let $dt = new TerminalOutcome(1);
      return $dt;
    }
    static create_NoTerminal() {
      let $dt = new TerminalOutcome(2);
      return $dt;
    }
    get is_UnsuccessfulStop() { return this.$tag === 0; }
    get is_QualifiedSuccess() { return this.$tag === 1; }
    get is_NoTerminal() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield TerminalOutcome.create_UnsuccessfulStop();
      yield TerminalOutcome.create_QualifiedSuccess();
      yield TerminalOutcome.create_NoTerminal();
    }
    toString() {
      if (this.$tag === 0) {
        return "TerminalOutcome.UnsuccessfulStop";
      } else if (this.$tag === 1) {
        return "TerminalOutcome.QualifiedSuccess";
      } else if (this.$tag === 2) {
        return "TerminalOutcome.NoTerminal";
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
      return _module.TerminalOutcome.create_UnsuccessfulStop();
    }
    static Rtd() {
      return class {
        static get Default() {
          return TerminalOutcome.Default();
        }
      };
    }
  }

  $module.RunState = class RunState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AtCompletionRejection() {
      let $dt = new RunState(0);
      return $dt;
    }
    static create_StopIssued() {
      let $dt = new RunState(1);
      return $dt;
    }
    static create_RunEndedUnsuccessful() {
      let $dt = new RunState(2);
      return $dt;
    }
    get is_AtCompletionRejection() { return this.$tag === 0; }
    get is_StopIssued() { return this.$tag === 1; }
    get is_RunEndedUnsuccessful() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield RunState.create_AtCompletionRejection();
      yield RunState.create_StopIssued();
      yield RunState.create_RunEndedUnsuccessful();
    }
    toString() {
      if (this.$tag === 0) {
        return "RunState.AtCompletionRejection";
      } else if (this.$tag === 1) {
        return "RunState.StopIssued";
      } else if (this.$tag === 2) {
        return "RunState.RunEndedUnsuccessful";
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
      return _module.RunState.create_AtCompletionRejection();
    }
    static Rtd() {
      return class {
        static get Default() {
          return RunState.Default();
        }
      };
    }
  }

  $module.Telemetry = class Telemetry {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TelemetryOn() {
      let $dt = new Telemetry(0);
      return $dt;
    }
    static create_TelemetryOff() {
      let $dt = new Telemetry(1);
      return $dt;
    }
    static create_TelemetryUnavailable() {
      let $dt = new Telemetry(2);
      return $dt;
    }
    get is_TelemetryOn() { return this.$tag === 0; }
    get is_TelemetryOff() { return this.$tag === 1; }
    get is_TelemetryUnavailable() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Telemetry.create_TelemetryOn();
      yield Telemetry.create_TelemetryOff();
      yield Telemetry.create_TelemetryUnavailable();
    }
    toString() {
      if (this.$tag === 0) {
        return "Telemetry.TelemetryOn";
      } else if (this.$tag === 1) {
        return "Telemetry.TelemetryOff";
      } else if (this.$tag === 2) {
        return "Telemetry.TelemetryUnavailable";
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
      return _module.Telemetry.create_TelemetryOn();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Telemetry.Default();
        }
      };
    }
  }

  $module.Occurrence = class Occurrence {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Fresh() {
      let $dt = new Occurrence(0);
      return $dt;
    }
    static create_Restore() {
      let $dt = new Occurrence(1);
      return $dt;
    }
    get is_Fresh() { return this.$tag === 0; }
    get is_Restore() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Occurrence.create_Fresh();
      yield Occurrence.create_Restore();
    }
    toString() {
      if (this.$tag === 0) {
        return "Occurrence.Fresh";
      } else if (this.$tag === 1) {
        return "Occurrence.Restore";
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
      return _module.Occurrence.create_Fresh();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Occurrence.Default();
        }
      };
    }
  }

  $module.RouteFacts = class RouteFacts {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_RouteFacts(executorPresent, workspaceAuthorized, demonstrationAuthorized, localContractAuthorized, executorRetained, workspaceRetained) {
      let $dt = new RouteFacts(0);
      $dt.executorPresent = executorPresent;
      $dt.workspaceAuthorized = workspaceAuthorized;
      $dt.demonstrationAuthorized = demonstrationAuthorized;
      $dt.localContractAuthorized = localContractAuthorized;
      $dt.executorRetained = executorRetained;
      $dt.workspaceRetained = workspaceRetained;
      return $dt;
    }
    get is_RouteFacts() { return this.$tag === 0; }
    get dtor_executorPresent() { return this.executorPresent; }
    get dtor_workspaceAuthorized() { return this.workspaceAuthorized; }
    get dtor_demonstrationAuthorized() { return this.demonstrationAuthorized; }
    get dtor_localContractAuthorized() { return this.localContractAuthorized; }
    get dtor_executorRetained() { return this.executorRetained; }
    get dtor_workspaceRetained() { return this.workspaceRetained; }
    toString() {
      if (this.$tag === 0) {
        return "RouteFacts.RouteFacts" + "(" + _dafny.toString(this.executorPresent) + ", " + _dafny.toString(this.workspaceAuthorized) + ", " + _dafny.toString(this.demonstrationAuthorized) + ", " + _dafny.toString(this.localContractAuthorized) + ", " + _dafny.toString(this.executorRetained) + ", " + _dafny.toString(this.workspaceRetained) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.executorPresent === other.executorPresent && this.workspaceAuthorized === other.workspaceAuthorized && this.demonstrationAuthorized === other.demonstrationAuthorized && this.localContractAuthorized === other.localContractAuthorized && this.executorRetained === other.executorRetained && this.workspaceRetained === other.workspaceRetained;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.RouteFacts.create_RouteFacts(false, false, false, false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return RouteFacts.Default();
        }
      };
    }
  }

  $module.Admission = class Admission {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Admitted() {
      let $dt = new Admission(0);
      return $dt;
    }
    static create_RefusedFreshUnroutable() {
      let $dt = new Admission(1);
      return $dt;
    }
    get is_Admitted() { return this.$tag === 0; }
    get is_RefusedFreshUnroutable() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Admission.create_Admitted();
      yield Admission.create_RefusedFreshUnroutable();
    }
    toString() {
      if (this.$tag === 0) {
        return "Admission.Admitted";
      } else if (this.$tag === 1) {
        return "Admission.RefusedFreshUnroutable";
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
      return _module.Admission.create_Admitted();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Admission.Default();
        }
      };
    }
  }

  $module.AdmissionStage = class AdmissionStage {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_RefusedBeforeDispatch() {
      let $dt = new AdmissionStage(0);
      return $dt;
    }
    static create_Dispatched() {
      let $dt = new AdmissionStage(1);
      return $dt;
    }
    get is_RefusedBeforeDispatch() { return this.$tag === 0; }
    get is_Dispatched() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield AdmissionStage.create_RefusedBeforeDispatch();
      yield AdmissionStage.create_Dispatched();
    }
    toString() {
      if (this.$tag === 0) {
        return "AdmissionStage.RefusedBeforeDispatch";
      } else if (this.$tag === 1) {
        return "AdmissionStage.Dispatched";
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
      return _module.AdmissionStage.create_RefusedBeforeDispatch();
    }
    static Rtd() {
      return class {
        static get Default() {
          return AdmissionStage.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
