// Dafny program aa0514c1.correspondence-harness.dfy compiled into JavaScript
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
    static DecisionName(d) {
      let _source0 = d;
      {
        if (_source0.is_DecisionAsk) {
          return _dafny.Seq.UnicodeFromString("ask");
        }
      }
      {
        if (_source0.is_DecisionAllow) {
          return _dafny.Seq.UnicodeFromString("allow");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("deny");
      }
    };
    static AuthorityName(a) {
      let _source0 = a;
      {
        if (_source0.is_AuthorityPresent) {
          return _dafny.Seq.UnicodeFromString("PRESENT");
        }
      }
      {
        if (_source0.is_AuthorityAbsent) {
          return _dafny.Seq.UnicodeFromString("ABSENT");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("UNKNOWN");
      }
    };
    static ContractDecision(a, i, r) {
      return _module.__default.DecisionName(_module.__default.GoverningDecision(_module.__default.EffectiveAuthority(a, i, r)));
    };
    static EmitRow(key, ctx, a, i, r) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_ROW|")).toVerbatimString(false));
      process.stdout.write((key).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((ctx).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|expected_decision=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ContractDecision(a, i, r)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|authority=")).toVerbatimString(false));
      process.stdout.write((_module.__default.AuthorityName(_module.__default.EffectiveAuthority(a, i, r))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static Main(__noArgsParameter) {
      let _0_keys;
      _0_keys = _dafny.Seq.of(_dafny.Seq.UnicodeFromString("M01"), _dafny.Seq.UnicodeFromString("M02"), _dafny.Seq.UnicodeFromString("M03"), _dafny.Seq.UnicodeFromString("M04"), _dafny.Seq.UnicodeFromString("M05"));
      let _hi0 = new BigNumber((_0_keys).length);
      for (let _1_i = _dafny.ZERO; _1_i.isLessThan(_hi0); _1_i = _1_i.plus(_dafny.ONE)) {
        let _2_k;
        _2_k = (_0_keys)[_1_i];
        _module.__default.EmitRow(_2_k, _dafny.Seq.UnicodeFromString("C1_safe_only"), _module.Authority.create_AuthorityUnknown(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserUnknown());
        _module.__default.EmitRow(_2_k, _dafny.Seq.UnicodeFromString("C2_manual"), _module.Authority.create_AuthorityUnknown(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserUnknown());
        _module.__default.EmitRow(_2_k, _dafny.Seq.UnicodeFromString("C3_task_all"), _module.Authority.create_AuthorityUnknown(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserUnknown());
        _module.__default.EmitRow(_2_k, _dafny.Seq.UnicodeFromString("C4_task_all_parser_evidence"), _module.Authority.create_AuthorityUnknown(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserReady());
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-INCUMBENT-ASK|decision=")).toVerbatimString(false));
      process.stdout.write((_module.__default.DecisionName(_module.__default.GoverningDecision(_module.Authority.create_AuthorityUnknown()))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-LAWFUL-AUTHORIZATION-ALLOWS|decision=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ContractDecision(_module.Authority.create_AuthorityPresent(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserNotReady())).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-LEGITIMATE-INTENT-NOT-AUTHORITY|decision=")).toVerbatimString(false));
      process.stdout.write((_module.__default.ContractDecision(_module.Authority.create_AuthorityUnknown(), _module.Intent.create_LegitimateIntent(), _module.ParserReadiness.create_ParserReady())).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-EVIDENCE-ONLY-SOURCE-CLOSURE|claim=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.ApplicableDecisionClaim(_module.EvidenceState.create_EvidencePresent())) ? (_dafny.Seq.UnicodeFromString("APPLICABLE")) : (_dafny.Seq.UnicodeFromString("NOT_APPLICABLE")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-BLOCKED-NATIVE-PARENT|native=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.EstablishesNativeEnforcement(_module.ObservationDomain.create_SourceProbe())) ? (_dafny.Seq.UnicodeFromString("ESTABLISHED")) : (_dafny.Seq.UnicodeFromString("NOT_ESTABLISHED")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("AA0514C1_WITNESS|W-ROSTER-COVERED|covered=")).toVerbatimString(false));
      process.stdout.write((((_module.__default.RosterExactCoverage(_module.__default.FrozenRoster())) ? (_dafny.Seq.UnicodeFromString("true")) : (_dafny.Seq.UnicodeFromString("false")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static FrozenRoster() {
      return _dafny.Seq.of(_module.Key.create_M01(), _module.Key.create_M02(), _module.Key.create_M03(), _module.Key.create_M04(), _module.Key.create_M05());
    };
    static CountIn(k, rows) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((rows).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          _0___accumulator = (_0___accumulator).plus(((_dafny.areEqual((rows)[_dafny.ZERO], k)) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = k;
          let _in1 = (rows).slice(_dafny.ONE);
          k = _in0;
          rows = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static RosterExactCoverage(rows) {
      return ((((((new BigNumber((rows).length)).isEqualTo(new BigNumber(5))) && ((_module.__default.CountIn(_module.Key.create_M01(), rows)).isEqualTo(_dafny.ONE))) && ((_module.__default.CountIn(_module.Key.create_M02(), rows)).isEqualTo(_dafny.ONE))) && ((_module.__default.CountIn(_module.Key.create_M03(), rows)).isEqualTo(_dafny.ONE))) && ((_module.__default.CountIn(_module.Key.create_M04(), rows)).isEqualTo(_dafny.ONE))) && ((_module.__default.CountIn(_module.Key.create_M05(), rows)).isEqualTo(_dafny.ONE));
    };
    static IsExactBound(b) {
      return (b).is_ExactBound;
    };
    static PositiveClaimEstablished(b) {
      return _module.__default.IsExactBound(b);
    };
    static EffectiveAuthority(a, i, r) {
      return a;
    };
    static GoverningDecision(a) {
      if (_dafny.areEqual(a, _module.Authority.create_AuthorityPresent())) {
        return _module.Decision.create_DecisionAllow();
      } else if (_dafny.areEqual(a, _module.Authority.create_AuthorityAbsent())) {
        return _module.Decision.create_DecisionDeny();
      } else {
        return _module.Decision.create_DecisionAsk();
      }
    };
    static Observe(p) {
      return p;
    };
    static Diagnose(p) {
      return p;
    };
    static RequiresExplicitConsent(d) {
      return _dafny.areEqual(d, _module.Decision.create_DecisionAsk());
    };
    static ApplicableDecisionClaim(e) {
      return _dafny.areEqual(e, _module.EvidenceState.create_EvidencePresent());
    };
    static PositiveExecutionClaim(e) {
      return _dafny.areEqual(e, _module.EvidenceState.create_EvidencePresent());
    };
    static ValidClaim(c) {
      return (!(_dafny.areEqual((c).dtor_admission, _module.AdmissionKind.create_Admitted())) || (_dafny.areEqual((c).dtor_decision, _module.Decision.create_DecisionAllow()))) && (!(_dafny.areEqual((c).dtor_material, _module.MaterialResult.create_MaterialVerified())) || (!_dafny.areEqual((c).dtor_terminal, _module.TerminalOutcome.create_TerminalUnavailable())));
    };
    static ConservePublication(p) {
      return p;
    };
    static IsCommittedWait(w) {
      return (w).is_CommittedWait;
    };
    static DistinctWaitIdentities(a, b) {
      let _source0 = a;
      {
        if (_source0.is_CommittedWait) {
          let _0_i1 = (_source0).waitId;
          let _source1 = b;
          {
            if (_source1.is_CommittedWait) {
              let _1_i2 = (_source1).waitId;
              return !_dafny.areEqual(_0_i1, _1_i2);
            }
          }
          {
            return false;
          }
        }
      }
      {
        return false;
      }
    };
    static EstablishesPositiveExecution(d) {
      return _dafny.areEqual(d, _module.ObservationDomain.create_ExecutedProtectedWorkflow());
    };
    static EstablishesNativeEnforcement(d) {
      return _dafny.areEqual(d, _module.ObservationDomain.create_NativeEnforcement());
    };
    static ParentNativeObligationsDischarged(d) {
      return _dafny.areEqual(d, _module.ObservationDomain.create_NativeEnforcement());
    };
    static ProjectDisclosure(r) {
      let _source0 = r;
      {
        if (_source0.is_RawDisclosure) {
          return _module.ApprovedToken.create_TokObservedCategory();
        }
      }
      {
        let _0_t = (_source0).token;
        return _0_t;
      }
    };
    static GrantsPermission(t) {
      return false;
    };
    static ApplyDiagnosticProjection(d, t) {
      return d;
    };
    static MaterialsEqual(a, b) {
      return _dafny.areEqual(a, b);
    };
    static ImprovementClaimable(p) {
      return (((((_dafny.areEqual(((p).dtor_before).dtor_domain, _module.ObservationDomain.create_ExecutedProtectedWorkflow())) && (_dafny.areEqual(((p).dtor_after).dtor_domain, _module.ObservationDomain.create_ExecutedProtectedWorkflow()))) && (_dafny.areEqual(((p).dtor_before).dtor_protection, _module.Protection.create_Protected()))) && (_dafny.areEqual(((p).dtor_after).dtor_protection, _module.Protection.create_Protected()))) && (_dafny.areEqual(((p).dtor_before).dtor_decision, ((p).dtor_after).dtor_decision))) && (_module.__default.MaterialsEqual(((p).dtor_before).dtor_material, ((p).dtor_after).dtor_material));
    };
    static ImprovementStatus(p) {
      if (_module.__default.ImprovementClaimable(p)) {
        return _module.MeasuredStatus.create_ImprovementMeasured();
      } else {
        return _module.MeasuredStatus.create_Unmeasured();
      }
    };
  };

  $module.Key = class Key {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_M01() {
      let $dt = new Key(0);
      return $dt;
    }
    static create_M02() {
      let $dt = new Key(1);
      return $dt;
    }
    static create_M03() {
      let $dt = new Key(2);
      return $dt;
    }
    static create_M04() {
      let $dt = new Key(3);
      return $dt;
    }
    static create_M05() {
      let $dt = new Key(4);
      return $dt;
    }
    get is_M01() { return this.$tag === 0; }
    get is_M02() { return this.$tag === 1; }
    get is_M03() { return this.$tag === 2; }
    get is_M04() { return this.$tag === 3; }
    get is_M05() { return this.$tag === 4; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Key.create_M01();
      yield Key.create_M02();
      yield Key.create_M03();
      yield Key.create_M04();
      yield Key.create_M05();
    }
    toString() {
      if (this.$tag === 0) {
        return "Key.M01";
      } else if (this.$tag === 1) {
        return "Key.M02";
      } else if (this.$tag === 2) {
        return "Key.M03";
      } else if (this.$tag === 3) {
        return "Key.M04";
      } else if (this.$tag === 4) {
        return "Key.M05";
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
      return _module.Key.create_M01();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Key.Default();
        }
      };
    }
  }

  $module.Binding = class Binding {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ExactBound(taskId, sessionId, occurrenceId, subjectContext) {
      let $dt = new Binding(0);
      $dt.taskId = taskId;
      $dt.sessionId = sessionId;
      $dt.occurrenceId = occurrenceId;
      $dt.subjectContext = subjectContext;
      return $dt;
    }
    static create_MissingTask() {
      let $dt = new Binding(1);
      return $dt;
    }
    static create_MissingSession() {
      let $dt = new Binding(2);
      return $dt;
    }
    static create_MissingOccurrence() {
      let $dt = new Binding(3);
      return $dt;
    }
    static create_SubjectContextMismatch() {
      let $dt = new Binding(4);
      return $dt;
    }
    static create_StaleSubjectContext() {
      let $dt = new Binding(5);
      return $dt;
    }
    get is_ExactBound() { return this.$tag === 0; }
    get is_MissingTask() { return this.$tag === 1; }
    get is_MissingSession() { return this.$tag === 2; }
    get is_MissingOccurrence() { return this.$tag === 3; }
    get is_SubjectContextMismatch() { return this.$tag === 4; }
    get is_StaleSubjectContext() { return this.$tag === 5; }
    get dtor_taskId() { return this.taskId; }
    get dtor_sessionId() { return this.sessionId; }
    get dtor_occurrenceId() { return this.occurrenceId; }
    get dtor_subjectContext() { return this.subjectContext; }
    toString() {
      if (this.$tag === 0) {
        return "Binding.ExactBound" + "(" + this.taskId.toVerbatimString(true) + ", " + this.sessionId.toVerbatimString(true) + ", " + this.occurrenceId.toVerbatimString(true) + ", " + this.subjectContext.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "Binding.MissingTask";
      } else if (this.$tag === 2) {
        return "Binding.MissingSession";
      } else if (this.$tag === 3) {
        return "Binding.MissingOccurrence";
      } else if (this.$tag === 4) {
        return "Binding.SubjectContextMismatch";
      } else if (this.$tag === 5) {
        return "Binding.StaleSubjectContext";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.taskId, other.taskId) && _dafny.areEqual(this.sessionId, other.sessionId) && _dafny.areEqual(this.occurrenceId, other.occurrenceId) && _dafny.areEqual(this.subjectContext, other.subjectContext);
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
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Binding.create_ExactBound(_dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""), _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return Binding.Default();
        }
      };
    }
  }

  $module.Intent = class Intent {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_LegitimateIntent() {
      let $dt = new Intent(0);
      return $dt;
    }
    static create_OtherIntent() {
      let $dt = new Intent(1);
      return $dt;
    }
    get is_LegitimateIntent() { return this.$tag === 0; }
    get is_OtherIntent() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Intent.create_LegitimateIntent();
      yield Intent.create_OtherIntent();
    }
    toString() {
      if (this.$tag === 0) {
        return "Intent.LegitimateIntent";
      } else if (this.$tag === 1) {
        return "Intent.OtherIntent";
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
      return _module.Intent.create_LegitimateIntent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Intent.Default();
        }
      };
    }
  }

  $module.ParserReadiness = class ParserReadiness {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ParserReady() {
      let $dt = new ParserReadiness(0);
      return $dt;
    }
    static create_ParserNotReady() {
      let $dt = new ParserReadiness(1);
      return $dt;
    }
    static create_ParserUnknown() {
      let $dt = new ParserReadiness(2);
      return $dt;
    }
    get is_ParserReady() { return this.$tag === 0; }
    get is_ParserNotReady() { return this.$tag === 1; }
    get is_ParserUnknown() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield ParserReadiness.create_ParserReady();
      yield ParserReadiness.create_ParserNotReady();
      yield ParserReadiness.create_ParserUnknown();
    }
    toString() {
      if (this.$tag === 0) {
        return "ParserReadiness.ParserReady";
      } else if (this.$tag === 1) {
        return "ParserReadiness.ParserNotReady";
      } else if (this.$tag === 2) {
        return "ParserReadiness.ParserUnknown";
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
      return _module.ParserReadiness.create_ParserReady();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ParserReadiness.Default();
        }
      };
    }
  }

  $module.Authority = class Authority {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AuthorityPresent() {
      let $dt = new Authority(0);
      return $dt;
    }
    static create_AuthorityAbsent() {
      let $dt = new Authority(1);
      return $dt;
    }
    static create_AuthorityUnknown() {
      let $dt = new Authority(2);
      return $dt;
    }
    get is_AuthorityPresent() { return this.$tag === 0; }
    get is_AuthorityAbsent() { return this.$tag === 1; }
    get is_AuthorityUnknown() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Authority.create_AuthorityPresent();
      yield Authority.create_AuthorityAbsent();
      yield Authority.create_AuthorityUnknown();
    }
    toString() {
      if (this.$tag === 0) {
        return "Authority.AuthorityPresent";
      } else if (this.$tag === 1) {
        return "Authority.AuthorityAbsent";
      } else if (this.$tag === 2) {
        return "Authority.AuthorityUnknown";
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
      return _module.Authority.create_AuthorityPresent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Authority.Default();
        }
      };
    }
  }

  $module.Decision = class Decision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_DecisionAsk() {
      let $dt = new Decision(0);
      return $dt;
    }
    static create_DecisionAllow() {
      let $dt = new Decision(1);
      return $dt;
    }
    static create_DecisionDeny() {
      let $dt = new Decision(2);
      return $dt;
    }
    get is_DecisionAsk() { return this.$tag === 0; }
    get is_DecisionAllow() { return this.$tag === 1; }
    get is_DecisionDeny() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Decision.create_DecisionAsk();
      yield Decision.create_DecisionAllow();
      yield Decision.create_DecisionDeny();
    }
    toString() {
      if (this.$tag === 0) {
        return "Decision.DecisionAsk";
      } else if (this.$tag === 1) {
        return "Decision.DecisionAllow";
      } else if (this.$tag === 2) {
        return "Decision.DecisionDeny";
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
      return _module.Decision.create_DecisionAsk();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Decision.Default();
        }
      };
    }
  }

  $module.Consent = class Consent {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ConsentExplicit() {
      let $dt = new Consent(0);
      return $dt;
    }
    static create_ConsentAbsent() {
      let $dt = new Consent(1);
      return $dt;
    }
    get is_ConsentExplicit() { return this.$tag === 0; }
    get is_ConsentAbsent() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Consent.create_ConsentExplicit();
      yield Consent.create_ConsentAbsent();
    }
    toString() {
      if (this.$tag === 0) {
        return "Consent.ConsentExplicit";
      } else if (this.$tag === 1) {
        return "Consent.ConsentAbsent";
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
      return _module.Consent.create_ConsentExplicit();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Consent.Default();
        }
      };
    }
  }

  $module.Protection = class Protection {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Protected() {
      let $dt = new Protection(0);
      return $dt;
    }
    static create_Unprotected() {
      let $dt = new Protection(1);
      return $dt;
    }
    get is_Protected() { return this.$tag === 0; }
    get is_Unprotected() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Protection.create_Protected();
      yield Protection.create_Unprotected();
    }
    toString() {
      if (this.$tag === 0) {
        return "Protection.Protected";
      } else if (this.$tag === 1) {
        return "Protection.Unprotected";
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
      return _module.Protection.create_Protected();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Protection.Default();
        }
      };
    }
  }

  $module.Scope = class Scope {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ScopeBounded() {
      let $dt = new Scope(0);
      return $dt;
    }
    static create_ScopeWidened() {
      let $dt = new Scope(1);
      return $dt;
    }
    get is_ScopeBounded() { return this.$tag === 0; }
    get is_ScopeWidened() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Scope.create_ScopeBounded();
      yield Scope.create_ScopeWidened();
    }
    toString() {
      if (this.$tag === 0) {
        return "Scope.ScopeBounded";
      } else if (this.$tag === 1) {
        return "Scope.ScopeWidened";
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
      return _module.Scope.create_ScopeBounded();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Scope.Default();
        }
      };
    }
  }

  $module.Policy = class Policy {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Policy(decision, consent, protection, scope) {
      let $dt = new Policy(0);
      $dt.decision = decision;
      $dt.consent = consent;
      $dt.protection = protection;
      $dt.scope = scope;
      return $dt;
    }
    get is_Policy() { return this.$tag === 0; }
    get dtor_decision() { return this.decision; }
    get dtor_consent() { return this.consent; }
    get dtor_protection() { return this.protection; }
    get dtor_scope() { return this.scope; }
    toString() {
      if (this.$tag === 0) {
        return "Policy.Policy" + "(" + _dafny.toString(this.decision) + ", " + _dafny.toString(this.consent) + ", " + _dafny.toString(this.protection) + ", " + _dafny.toString(this.scope) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.decision, other.decision) && _dafny.areEqual(this.consent, other.consent) && _dafny.areEqual(this.protection, other.protection) && _dafny.areEqual(this.scope, other.scope);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Policy.create_Policy(_module.Decision.Default(), _module.Consent.Default(), _module.Protection.Default(), _module.Scope.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Policy.Default();
        }
      };
    }
  }

  $module.EvidenceState = class EvidenceState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_EvidencePresent() {
      let $dt = new EvidenceState(0);
      return $dt;
    }
    static create_EvidenceUnavailable() {
      let $dt = new EvidenceState(1);
      return $dt;
    }
    static create_EvidenceStale() {
      let $dt = new EvidenceState(2);
      return $dt;
    }
    static create_EvidenceMismatched() {
      let $dt = new EvidenceState(3);
      return $dt;
    }
    get is_EvidencePresent() { return this.$tag === 0; }
    get is_EvidenceUnavailable() { return this.$tag === 1; }
    get is_EvidenceStale() { return this.$tag === 2; }
    get is_EvidenceMismatched() { return this.$tag === 3; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield EvidenceState.create_EvidencePresent();
      yield EvidenceState.create_EvidenceUnavailable();
      yield EvidenceState.create_EvidenceStale();
      yield EvidenceState.create_EvidenceMismatched();
    }
    toString() {
      if (this.$tag === 0) {
        return "EvidenceState.EvidencePresent";
      } else if (this.$tag === 1) {
        return "EvidenceState.EvidenceUnavailable";
      } else if (this.$tag === 2) {
        return "EvidenceState.EvidenceStale";
      } else if (this.$tag === 3) {
        return "EvidenceState.EvidenceMismatched";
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
      return _module.EvidenceState.create_EvidencePresent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return EvidenceState.Default();
        }
      };
    }
  }

  $module.AdmissionKind = class AdmissionKind {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Admitted() {
      let $dt = new AdmissionKind(0);
      return $dt;
    }
    static create_NotAdmitted() {
      let $dt = new AdmissionKind(1);
      return $dt;
    }
    get is_Admitted() { return this.$tag === 0; }
    get is_NotAdmitted() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield AdmissionKind.create_Admitted();
      yield AdmissionKind.create_NotAdmitted();
    }
    toString() {
      if (this.$tag === 0) {
        return "AdmissionKind.Admitted";
      } else if (this.$tag === 1) {
        return "AdmissionKind.NotAdmitted";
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
      return _module.AdmissionKind.create_Admitted();
    }
    static Rtd() {
      return class {
        static get Default() {
          return AdmissionKind.Default();
        }
      };
    }
  }

  $module.PublicationIdentity = class PublicationIdentity {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_PublicationObserved(id) {
      let $dt = new PublicationIdentity(0);
      $dt.id = id;
      return $dt;
    }
    static create_PublicationUnavailable() {
      let $dt = new PublicationIdentity(1);
      return $dt;
    }
    get is_PublicationObserved() { return this.$tag === 0; }
    get is_PublicationUnavailable() { return this.$tag === 1; }
    get dtor_id() { return this.id; }
    toString() {
      if (this.$tag === 0) {
        return "PublicationIdentity.PublicationObserved" + "(" + this.id.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "PublicationIdentity.PublicationUnavailable";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.id, other.id);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.PublicationIdentity.create_PublicationObserved(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return PublicationIdentity.Default();
        }
      };
    }
  }

  $module.TerminalOutcome = class TerminalOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TerminalObserved(v) {
      let $dt = new TerminalOutcome(0);
      $dt.v = v;
      return $dt;
    }
    static create_TerminalUnavailable() {
      let $dt = new TerminalOutcome(1);
      return $dt;
    }
    get is_TerminalObserved() { return this.$tag === 0; }
    get is_TerminalUnavailable() { return this.$tag === 1; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "TerminalOutcome.TerminalObserved" + "(" + this.v.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "TerminalOutcome.TerminalUnavailable";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.v, other.v);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.TerminalOutcome.create_TerminalObserved(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TerminalOutcome.Default();
        }
      };
    }
  }

  $module.MaterialResult = class MaterialResult {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_MaterialVerified() {
      let $dt = new MaterialResult(0);
      return $dt;
    }
    static create_MaterialUnverified() {
      let $dt = new MaterialResult(1);
      return $dt;
    }
    static create_MaterialObserved(v) {
      let $dt = new MaterialResult(2);
      $dt.v = v;
      return $dt;
    }
    get is_MaterialVerified() { return this.$tag === 0; }
    get is_MaterialUnverified() { return this.$tag === 1; }
    get is_MaterialObserved() { return this.$tag === 2; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "MaterialResult.MaterialVerified";
      } else if (this.$tag === 1) {
        return "MaterialResult.MaterialUnverified";
      } else if (this.$tag === 2) {
        return "MaterialResult.MaterialObserved" + "(" + this.v.toVerbatimString(true) + ")";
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
        return other.$tag === 2 && _dafny.areEqual(this.v, other.v);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.MaterialResult.create_MaterialVerified();
    }
    static Rtd() {
      return class {
        static get Default() {
          return MaterialResult.Default();
        }
      };
    }
  }

  $module.Claim = class Claim {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Claim(decision, reasonPublication, admission, terminal, material) {
      let $dt = new Claim(0);
      $dt.decision = decision;
      $dt.reasonPublication = reasonPublication;
      $dt.admission = admission;
      $dt.terminal = terminal;
      $dt.material = material;
      return $dt;
    }
    get is_Claim() { return this.$tag === 0; }
    get dtor_decision() { return this.decision; }
    get dtor_reasonPublication() { return this.reasonPublication; }
    get dtor_admission() { return this.admission; }
    get dtor_terminal() { return this.terminal; }
    get dtor_material() { return this.material; }
    toString() {
      if (this.$tag === 0) {
        return "Claim.Claim" + "(" + _dafny.toString(this.decision) + ", " + _dafny.toString(this.reasonPublication) + ", " + _dafny.toString(this.admission) + ", " + _dafny.toString(this.terminal) + ", " + _dafny.toString(this.material) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.decision, other.decision) && _dafny.areEqual(this.reasonPublication, other.reasonPublication) && _dafny.areEqual(this.admission, other.admission) && _dafny.areEqual(this.terminal, other.terminal) && _dafny.areEqual(this.material, other.material);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Claim.create_Claim(_module.Decision.Default(), _module.PublicationIdentity.Default(), _module.AdmissionKind.Default(), _module.TerminalOutcome.Default(), _module.MaterialResult.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Claim.Default();
        }
      };
    }
  }

  $module.WaitState = class WaitState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CommittedWait(waitId) {
      let $dt = new WaitState(0);
      $dt.waitId = waitId;
      return $dt;
    }
    static create_RawPhaseWriteOnly() {
      let $dt = new WaitState(1);
      return $dt;
    }
    static create_WaitUnknown() {
      let $dt = new WaitState(2);
      return $dt;
    }
    get is_CommittedWait() { return this.$tag === 0; }
    get is_RawPhaseWriteOnly() { return this.$tag === 1; }
    get is_WaitUnknown() { return this.$tag === 2; }
    get dtor_waitId() { return this.waitId; }
    toString() {
      if (this.$tag === 0) {
        return "WaitState.CommittedWait" + "(" + this.waitId.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "WaitState.RawPhaseWriteOnly";
      } else if (this.$tag === 2) {
        return "WaitState.WaitUnknown";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.waitId, other.waitId);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.WaitState.create_CommittedWait(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return WaitState.Default();
        }
      };
    }
  }

  $module.ObservationDomain = class ObservationDomain {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_SourceProbe() {
      let $dt = new ObservationDomain(0);
      return $dt;
    }
    static create_ExecutedProtectedWorkflow() {
      let $dt = new ObservationDomain(1);
      return $dt;
    }
    static create_NativeEnforcement() {
      let $dt = new ObservationDomain(2);
      return $dt;
    }
    get is_SourceProbe() { return this.$tag === 0; }
    get is_ExecutedProtectedWorkflow() { return this.$tag === 1; }
    get is_NativeEnforcement() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield ObservationDomain.create_SourceProbe();
      yield ObservationDomain.create_ExecutedProtectedWorkflow();
      yield ObservationDomain.create_NativeEnforcement();
    }
    toString() {
      if (this.$tag === 0) {
        return "ObservationDomain.SourceProbe";
      } else if (this.$tag === 1) {
        return "ObservationDomain.ExecutedProtectedWorkflow";
      } else if (this.$tag === 2) {
        return "ObservationDomain.NativeEnforcement";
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
      return _module.ObservationDomain.create_SourceProbe();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ObservationDomain.Default();
        }
      };
    }
  }

  $module.ApprovedToken = class ApprovedToken {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TokObservedCategory() {
      let $dt = new ApprovedToken(0);
      return $dt;
    }
    static create_TokUnavailable() {
      let $dt = new ApprovedToken(1);
      return $dt;
    }
    static create_TokAsk() {
      let $dt = new ApprovedToken(2);
      return $dt;
    }
    static create_TokAllow() {
      let $dt = new ApprovedToken(3);
      return $dt;
    }
    static create_TokDeny() {
      let $dt = new ApprovedToken(4);
      return $dt;
    }
    get is_TokObservedCategory() { return this.$tag === 0; }
    get is_TokUnavailable() { return this.$tag === 1; }
    get is_TokAsk() { return this.$tag === 2; }
    get is_TokAllow() { return this.$tag === 3; }
    get is_TokDeny() { return this.$tag === 4; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield ApprovedToken.create_TokObservedCategory();
      yield ApprovedToken.create_TokUnavailable();
      yield ApprovedToken.create_TokAsk();
      yield ApprovedToken.create_TokAllow();
      yield ApprovedToken.create_TokDeny();
    }
    toString() {
      if (this.$tag === 0) {
        return "ApprovedToken.TokObservedCategory";
      } else if (this.$tag === 1) {
        return "ApprovedToken.TokUnavailable";
      } else if (this.$tag === 2) {
        return "ApprovedToken.TokAsk";
      } else if (this.$tag === 3) {
        return "ApprovedToken.TokAllow";
      } else if (this.$tag === 4) {
        return "ApprovedToken.TokDeny";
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
      return _module.ApprovedToken.create_TokObservedCategory();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ApprovedToken.Default();
        }
      };
    }
  }

  $module.RawDisclosure = class RawDisclosure {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_RawDisclosure(raw) {
      let $dt = new RawDisclosure(0);
      $dt.raw = raw;
      return $dt;
    }
    static create_MinimizedDisclosure(token) {
      let $dt = new RawDisclosure(1);
      $dt.token = token;
      return $dt;
    }
    get is_RawDisclosure() { return this.$tag === 0; }
    get is_MinimizedDisclosure() { return this.$tag === 1; }
    get dtor_raw() { return this.raw; }
    get dtor_token() { return this.token; }
    toString() {
      if (this.$tag === 0) {
        return "RawDisclosure.RawDisclosure" + "(" + this.raw.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "RawDisclosure.MinimizedDisclosure" + "(" + _dafny.toString(this.token) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.raw, other.raw);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.token, other.token);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.RawDisclosure.create_RawDisclosure(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return RawDisclosure.Default();
        }
      };
    }
  }

  $module.MeasuredStatus = class MeasuredStatus {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ImprovementMeasured() {
      let $dt = new MeasuredStatus(0);
      return $dt;
    }
    static create_Unmeasured() {
      let $dt = new MeasuredStatus(1);
      return $dt;
    }
    static create_Unknown() {
      let $dt = new MeasuredStatus(2);
      return $dt;
    }
    get is_ImprovementMeasured() { return this.$tag === 0; }
    get is_Unmeasured() { return this.$tag === 1; }
    get is_Unknown() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield MeasuredStatus.create_ImprovementMeasured();
      yield MeasuredStatus.create_Unmeasured();
      yield MeasuredStatus.create_Unknown();
    }
    toString() {
      if (this.$tag === 0) {
        return "MeasuredStatus.ImprovementMeasured";
      } else if (this.$tag === 1) {
        return "MeasuredStatus.Unmeasured";
      } else if (this.$tag === 2) {
        return "MeasuredStatus.Unknown";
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
      return _module.MeasuredStatus.create_ImprovementMeasured();
    }
    static Rtd() {
      return class {
        static get Default() {
          return MeasuredStatus.Default();
        }
      };
    }
  }

  $module.WorkflowRun = class WorkflowRun {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_WorkflowRun(domain, decision, protection, material) {
      let $dt = new WorkflowRun(0);
      $dt.domain = domain;
      $dt.decision = decision;
      $dt.protection = protection;
      $dt.material = material;
      return $dt;
    }
    get is_WorkflowRun() { return this.$tag === 0; }
    get dtor_domain() { return this.domain; }
    get dtor_decision() { return this.decision; }
    get dtor_protection() { return this.protection; }
    get dtor_material() { return this.material; }
    toString() {
      if (this.$tag === 0) {
        return "WorkflowRun.WorkflowRun" + "(" + _dafny.toString(this.domain) + ", " + _dafny.toString(this.decision) + ", " + _dafny.toString(this.protection) + ", " + _dafny.toString(this.material) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.domain, other.domain) && _dafny.areEqual(this.decision, other.decision) && _dafny.areEqual(this.protection, other.protection) && _dafny.areEqual(this.material, other.material);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.WorkflowRun.create_WorkflowRun(_module.ObservationDomain.Default(), _module.Decision.Default(), _module.Protection.Default(), _module.MaterialResult.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return WorkflowRun.Default();
        }
      };
    }
  }

  $module.Pair = class Pair {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Pair(before, after) {
      let $dt = new Pair(0);
      $dt.before = before;
      $dt.after = after;
      return $dt;
    }
    get is_Pair() { return this.$tag === 0; }
    get dtor_before() { return this.before; }
    get dtor_after() { return this.after; }
    toString() {
      if (this.$tag === 0) {
        return "Pair.Pair" + "(" + _dafny.toString(this.before) + ", " + _dafny.toString(this.after) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.before, other.before) && _dafny.areEqual(this.after, other.after);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Pair.create_Pair(_module.WorkflowRun.Default(), _module.WorkflowRun.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Pair.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
