// Dafny program stq01c3.oracle-harness.dfy compiled into JavaScript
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
    static OTag(o) {
      let _source0 = o;
      {
        if (_source0.is_AcceptedSuccess) {
          return _dafny.Seq.UnicodeFromString("accepted_success");
        }
      }
      {
        if (_source0.is_AcceptedNonSuccess) {
          return _dafny.Seq.UnicodeFromString("accepted_non_success");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("unestablished");
      }
    };
    static OccTag(x) {
      let _source0 = x;
      {
        if (_source0.is_CurrentOccurrence) {
          return _dafny.Seq.UnicodeFromString("current");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("foreign");
      }
    };
    static ITag(i) {
      let _source0 = i;
      {
        if (_source0.is_IncumbentEligible) {
          return _dafny.Seq.UnicodeFromString("eligible");
        }
      }
      {
        if (_source0.is_IncumbentHeld) {
          return _dafny.Seq.UnicodeFromString("held");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("denied");
      }
    };
    static STag(s) {
      let _source0 = s;
      {
        if (_source0.is_DirectSite) {
          return _dafny.Seq.UnicodeFromString("direct");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("deferred");
      }
    };
    static DTag(d) {
      let _source0 = d;
      {
        if (_source0.is_CommitSuccess) {
          return _dafny.Seq.UnicodeFromString("commit_success");
        }
      }
      {
        if (_source0.is_WithholdResumable) {
          return _dafny.Seq.UnicodeFromString("withhold_resumable");
        }
      }
      {
        if (_source0.is_HoldDeferred) {
          return _dafny.Seq.UnicodeFromString("hold_deferred");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("deny_unqualified");
      }
    };
    static MTag(m) {
      let _source0 = m;
      {
        if (_source0.is_MarkerAbsent) {
          return _dafny.Seq.UnicodeFromString("absent");
        }
      }
      {
        if (_source0.is_MarkerForThisOccurrence) {
          return _dafny.Seq.UnicodeFromString("this_occurrence");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("another_occurrence");
      }
    };
    static RTag(r) {
      let _source0 = r;
      {
        if (_source0.is_ReleaseNoMarker) {
          return _dafny.Seq.UnicodeFromString("no_marker");
        }
      }
      {
        if (_source0.is_ReleaseWithhold) {
          return _dafny.Seq.UnicodeFromString("withhold");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("commit");
      }
    };
    static Main(__noArgsParameter) {
      let _0_os;
      _0_os = _dafny.Seq.of(_module.Outcome.create_AcceptedSuccess(), _module.Outcome.create_AcceptedNonSuccess(), _module.Outcome.create_Unestablished());
      let _1_occs;
      _1_occs = _dafny.Seq.of(_module.Occurrence.create_CurrentOccurrence(), _module.Occurrence.create_ForeignOccurrence());
      let _2_incs;
      _2_incs = _dafny.Seq.of(_module.Incumbent.create_IncumbentEligible(), _module.Incumbent.create_IncumbentHeld(), _module.Incumbent.create_IncumbentDenied());
      let _3_sites;
      _3_sites = _dafny.Seq.of(_module.Site.create_DirectSite(), _module.Site.create_DeferredSite());
      let _4_marks;
      _4_marks = _dafny.Seq.of(_module.Marker.create_MarkerAbsent(), _module.Marker.create_MarkerForThisOccurrence(), _module.Marker.create_MarkerForAnotherOccurrence());
      let _5_decisionCount;
      _5_decisionCount = _dafny.ZERO;
      let _6_releaseCount;
      _6_releaseCount = _dafny.ZERO;
      process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3_ROWS_BEGIN\n")).toVerbatimString(false));
      let _hi0 = new BigNumber((_0_os).length);
      for (let _7_a = _dafny.ZERO; _7_a.isLessThan(_hi0); _7_a = _7_a.plus(_dafny.ONE)) {
        let _hi1 = new BigNumber((_1_occs).length);
        for (let _8_b = _dafny.ZERO; _8_b.isLessThan(_hi1); _8_b = _8_b.plus(_dafny.ONE)) {
          let _hi2 = new BigNumber((_2_incs).length);
          for (let _9_c = _dafny.ZERO; _9_c.isLessThan(_hi2); _9_c = _9_c.plus(_dafny.ONE)) {
            let _hi3 = new BigNumber((_3_sites).length);
            for (let _10_d = _dafny.ZERO; _10_d.isLessThan(_hi3); _10_d = _10_d.plus(_dafny.ONE)) {
              let _11_dec;
              _11_dec = _module.__default.Decide((_0_os)[_7_a], (_1_occs)[_8_b], (_2_incs)[_9_c], (_3_sites)[_10_d]);
              process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3|kind=decision;o=")).toVerbatimString(false));
              process.stdout.write((_module.__default.OTag((_0_os)[_7_a])).toVerbatimString(false));
              process.stdout.write((_dafny.Seq.UnicodeFromString(";occ=")).toVerbatimString(false));
              process.stdout.write((_module.__default.OccTag((_1_occs)[_8_b])).toVerbatimString(false));
              process.stdout.write((_dafny.Seq.UnicodeFromString(";i=")).toVerbatimString(false));
              process.stdout.write((_module.__default.ITag((_2_incs)[_9_c])).toVerbatimString(false));
              process.stdout.write((_dafny.Seq.UnicodeFromString(";s=")).toVerbatimString(false));
              process.stdout.write((_module.__default.STag((_3_sites)[_10_d])).toVerbatimString(false));
              process.stdout.write((_dafny.Seq.UnicodeFromString("|decision=")).toVerbatimString(false));
              process.stdout.write((_module.__default.DTag(_11_dec)).toVerbatimString(false));
              process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
              _5_decisionCount = (_5_decisionCount).plus(_dafny.ONE);
            }
          }
        }
      }
      let _hi4 = new BigNumber((_4_marks).length);
      for (let _12_a = _dafny.ZERO; _12_a.isLessThan(_hi4); _12_a = _12_a.plus(_dafny.ONE)) {
        let _hi5 = new BigNumber((_0_os).length);
        for (let _13_b = _dafny.ZERO; _13_b.isLessThan(_hi5); _13_b = _13_b.plus(_dafny.ONE)) {
          let _hi6 = new BigNumber((_1_occs).length);
          for (let _14_c = _dafny.ZERO; _14_c.isLessThan(_hi6); _14_c = _14_c.plus(_dafny.ONE)) {
            let _15_rel;
            _15_rel = _module.__default.Release((_4_marks)[_12_a], (_0_os)[_13_b], (_1_occs)[_14_c]);
            process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3|kind=release;m=")).toVerbatimString(false));
            process.stdout.write((_module.__default.MTag((_4_marks)[_12_a])).toVerbatimString(false));
            process.stdout.write((_dafny.Seq.UnicodeFromString(";o=")).toVerbatimString(false));
            process.stdout.write((_module.__default.OTag((_0_os)[_13_b])).toVerbatimString(false));
            process.stdout.write((_dafny.Seq.UnicodeFromString(";occ=")).toVerbatimString(false));
            process.stdout.write((_module.__default.OccTag((_1_occs)[_14_c])).toVerbatimString(false));
            process.stdout.write((_dafny.Seq.UnicodeFromString("|release=")).toVerbatimString(false));
            process.stdout.write((_module.__default.RTag(_15_rel)).toVerbatimString(false));
            process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
            _6_releaseCount = (_6_releaseCount).plus(_dafny.ONE);
          }
        }
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3_DECISIONS=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_5_decisionCount));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3_RELEASES=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_6_releaseCount));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3_TOTAL=")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_5_decisionCount).plus(_6_releaseCount)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("STQ01C3_ROWS_END\n")).toVerbatimString(false));
      return;
    }
    static IsCurrentAcceptedNonSuccess(o, occ) {
      return (_dafny.areEqual(o, _module.Outcome.create_AcceptedNonSuccess())) && (_dafny.areEqual(occ, _module.Occurrence.create_CurrentOccurrence()));
    };
    static IncumbentDecision(i) {
      let _source0 = i;
      {
        if (_source0.is_IncumbentEligible) {
          return _module.Decision.create_CommitSuccess();
        }
      }
      {
        if (_source0.is_IncumbentHeld) {
          return _module.Decision.create_HoldDeferred();
        }
      }
      {
        return _module.Decision.create_DenyUnqualified();
      }
    };
    static Decide(o, occ, i, s) {
      if (_module.__default.IsCurrentAcceptedNonSuccess(o, occ)) {
        return _module.Decision.create_WithholdResumable();
      } else {
        return _module.__default.IncumbentDecision(i);
      }
    };
    static NextMarker(m, o, occ, i, s) {
      if (_module.__default.IsCurrentAcceptedNonSuccess(o, occ)) {
        return _module.Marker.create_MarkerAbsent();
      } else if (_dafny.areEqual(i, _module.Incumbent.create_IncumbentEligible())) {
        return _module.Marker.create_MarkerAbsent();
      } else if (_dafny.areEqual(i, _module.Incumbent.create_IncumbentHeld())) {
        return _module.Marker.create_MarkerForThisOccurrence();
      } else {
        return m;
      }
    };
    static Step(st, o, occ, i, s) {
      return _module.HostState.create_HostState((st).dtor_reportRetained, (st).dtor_obligationOutstanding, _module.__default.NextMarker((st).dtor_marker, o, occ, i, s), _module.__default.Decide(o, occ, i, s));
    };
    static Release(m, o, occ) {
      let _source0 = m;
      {
        if (_source0.is_MarkerAbsent) {
          return _module.ReleaseDecision.create_ReleaseNoMarker();
        }
      }
      {
        if (_source0.is_MarkerForAnotherOccurrence) {
          return _module.ReleaseDecision.create_ReleaseNoMarker();
        }
      }
      {
        if (_module.__default.IsCurrentAcceptedNonSuccess(o, occ)) {
          return _module.ReleaseDecision.create_ReleaseWithhold();
        } else {
          return _module.ReleaseDecision.create_ReleaseCommit();
        }
      }
    };
  };

  $module.Outcome = class Outcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AcceptedSuccess() {
      let $dt = new Outcome(0);
      return $dt;
    }
    static create_AcceptedNonSuccess() {
      let $dt = new Outcome(1);
      return $dt;
    }
    static create_Unestablished() {
      let $dt = new Outcome(2);
      return $dt;
    }
    get is_AcceptedSuccess() { return this.$tag === 0; }
    get is_AcceptedNonSuccess() { return this.$tag === 1; }
    get is_Unestablished() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Outcome.create_AcceptedSuccess();
      yield Outcome.create_AcceptedNonSuccess();
      yield Outcome.create_Unestablished();
    }
    toString() {
      if (this.$tag === 0) {
        return "Outcome.AcceptedSuccess";
      } else if (this.$tag === 1) {
        return "Outcome.AcceptedNonSuccess";
      } else if (this.$tag === 2) {
        return "Outcome.Unestablished";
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
      return _module.Outcome.create_AcceptedSuccess();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Outcome.Default();
        }
      };
    }
  }

  $module.Occurrence = class Occurrence {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CurrentOccurrence() {
      let $dt = new Occurrence(0);
      return $dt;
    }
    static create_ForeignOccurrence() {
      let $dt = new Occurrence(1);
      return $dt;
    }
    get is_CurrentOccurrence() { return this.$tag === 0; }
    get is_ForeignOccurrence() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Occurrence.create_CurrentOccurrence();
      yield Occurrence.create_ForeignOccurrence();
    }
    toString() {
      if (this.$tag === 0) {
        return "Occurrence.CurrentOccurrence";
      } else if (this.$tag === 1) {
        return "Occurrence.ForeignOccurrence";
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
      return _module.Occurrence.create_CurrentOccurrence();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Occurrence.Default();
        }
      };
    }
  }

  $module.Incumbent = class Incumbent {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_IncumbentEligible() {
      let $dt = new Incumbent(0);
      return $dt;
    }
    static create_IncumbentHeld() {
      let $dt = new Incumbent(1);
      return $dt;
    }
    static create_IncumbentDenied() {
      let $dt = new Incumbent(2);
      return $dt;
    }
    get is_IncumbentEligible() { return this.$tag === 0; }
    get is_IncumbentHeld() { return this.$tag === 1; }
    get is_IncumbentDenied() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Incumbent.create_IncumbentEligible();
      yield Incumbent.create_IncumbentHeld();
      yield Incumbent.create_IncumbentDenied();
    }
    toString() {
      if (this.$tag === 0) {
        return "Incumbent.IncumbentEligible";
      } else if (this.$tag === 1) {
        return "Incumbent.IncumbentHeld";
      } else if (this.$tag === 2) {
        return "Incumbent.IncumbentDenied";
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
      return _module.Incumbent.create_IncumbentEligible();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Incumbent.Default();
        }
      };
    }
  }

  $module.Site = class Site {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_DirectSite() {
      let $dt = new Site(0);
      return $dt;
    }
    static create_DeferredSite() {
      let $dt = new Site(1);
      return $dt;
    }
    get is_DirectSite() { return this.$tag === 0; }
    get is_DeferredSite() { return this.$tag === 1; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Site.create_DirectSite();
      yield Site.create_DeferredSite();
    }
    toString() {
      if (this.$tag === 0) {
        return "Site.DirectSite";
      } else if (this.$tag === 1) {
        return "Site.DeferredSite";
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
      return _module.Site.create_DirectSite();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Site.Default();
        }
      };
    }
  }

  $module.Decision = class Decision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CommitSuccess() {
      let $dt = new Decision(0);
      return $dt;
    }
    static create_WithholdResumable() {
      let $dt = new Decision(1);
      return $dt;
    }
    static create_HoldDeferred() {
      let $dt = new Decision(2);
      return $dt;
    }
    static create_DenyUnqualified() {
      let $dt = new Decision(3);
      return $dt;
    }
    get is_CommitSuccess() { return this.$tag === 0; }
    get is_WithholdResumable() { return this.$tag === 1; }
    get is_HoldDeferred() { return this.$tag === 2; }
    get is_DenyUnqualified() { return this.$tag === 3; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Decision.create_CommitSuccess();
      yield Decision.create_WithholdResumable();
      yield Decision.create_HoldDeferred();
      yield Decision.create_DenyUnqualified();
    }
    toString() {
      if (this.$tag === 0) {
        return "Decision.CommitSuccess";
      } else if (this.$tag === 1) {
        return "Decision.WithholdResumable";
      } else if (this.$tag === 2) {
        return "Decision.HoldDeferred";
      } else if (this.$tag === 3) {
        return "Decision.DenyUnqualified";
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
      return _module.Decision.create_CommitSuccess();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Decision.Default();
        }
      };
    }
  }

  $module.Marker = class Marker {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_MarkerAbsent() {
      let $dt = new Marker(0);
      return $dt;
    }
    static create_MarkerForThisOccurrence() {
      let $dt = new Marker(1);
      return $dt;
    }
    static create_MarkerForAnotherOccurrence() {
      let $dt = new Marker(2);
      return $dt;
    }
    get is_MarkerAbsent() { return this.$tag === 0; }
    get is_MarkerForThisOccurrence() { return this.$tag === 1; }
    get is_MarkerForAnotherOccurrence() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Marker.create_MarkerAbsent();
      yield Marker.create_MarkerForThisOccurrence();
      yield Marker.create_MarkerForAnotherOccurrence();
    }
    toString() {
      if (this.$tag === 0) {
        return "Marker.MarkerAbsent";
      } else if (this.$tag === 1) {
        return "Marker.MarkerForThisOccurrence";
      } else if (this.$tag === 2) {
        return "Marker.MarkerForAnotherOccurrence";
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
      return _module.Marker.create_MarkerAbsent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Marker.Default();
        }
      };
    }
  }

  $module.ReleaseDecision = class ReleaseDecision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ReleaseNoMarker() {
      let $dt = new ReleaseDecision(0);
      return $dt;
    }
    static create_ReleaseWithhold() {
      let $dt = new ReleaseDecision(1);
      return $dt;
    }
    static create_ReleaseCommit() {
      let $dt = new ReleaseDecision(2);
      return $dt;
    }
    get is_ReleaseNoMarker() { return this.$tag === 0; }
    get is_ReleaseWithhold() { return this.$tag === 1; }
    get is_ReleaseCommit() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield ReleaseDecision.create_ReleaseNoMarker();
      yield ReleaseDecision.create_ReleaseWithhold();
      yield ReleaseDecision.create_ReleaseCommit();
    }
    toString() {
      if (this.$tag === 0) {
        return "ReleaseDecision.ReleaseNoMarker";
      } else if (this.$tag === 1) {
        return "ReleaseDecision.ReleaseWithhold";
      } else if (this.$tag === 2) {
        return "ReleaseDecision.ReleaseCommit";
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
      return _module.ReleaseDecision.create_ReleaseNoMarker();
    }
    static Rtd() {
      return class {
        static get Default() {
          return ReleaseDecision.Default();
        }
      };
    }
  }

  $module.HostState = class HostState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_HostState(reportRetained, obligationOutstanding, marker, lastDecision) {
      let $dt = new HostState(0);
      $dt.reportRetained = reportRetained;
      $dt.obligationOutstanding = obligationOutstanding;
      $dt.marker = marker;
      $dt.lastDecision = lastDecision;
      return $dt;
    }
    get is_HostState() { return this.$tag === 0; }
    get dtor_reportRetained() { return this.reportRetained; }
    get dtor_obligationOutstanding() { return this.obligationOutstanding; }
    get dtor_marker() { return this.marker; }
    get dtor_lastDecision() { return this.lastDecision; }
    toString() {
      if (this.$tag === 0) {
        return "HostState.HostState" + "(" + _dafny.toString(this.reportRetained) + ", " + _dafny.toString(this.obligationOutstanding) + ", " + _dafny.toString(this.marker) + ", " + _dafny.toString(this.lastDecision) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.reportRetained === other.reportRetained && this.obligationOutstanding === other.obligationOutstanding && _dafny.areEqual(this.marker, other.marker) && _dafny.areEqual(this.lastDecision, other.lastDecision);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.HostState.create_HostState(false, false, _module.Marker.Default(), _module.Decision.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return HostState.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
