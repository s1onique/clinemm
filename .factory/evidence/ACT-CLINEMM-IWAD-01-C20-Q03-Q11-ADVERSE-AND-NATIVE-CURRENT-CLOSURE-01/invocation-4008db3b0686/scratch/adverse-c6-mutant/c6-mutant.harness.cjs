// Dafny program c6-mutant.harness.dfy compiled into JavaScript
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
let Iwad01C6InitAllocation = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Iwad01C6InitAllocation._default";
    }
    _parentTraits() {
      return [];
    }
    static Continuable(s) {
      return (_dafny.areEqual(s, Iwad01C6InitAllocation.WorkState.create_Pending())) || (_dafny.areEqual(s, Iwad01C6InitAllocation.WorkState.create_InProgress()));
    };
    static Disposed(s) {
      return ((_dafny.areEqual(s, Iwad01C6InitAllocation.WorkState.create_Verified())) || (_dafny.areEqual(s, Iwad01C6InitAllocation.WorkState.create_Attested()))) || (_dafny.areEqual(s, Iwad01C6InitAllocation.WorkState.create_Withdrawn()));
    };
    static ZeroOpt(o) {
      return (_dafny.areEqual(o, Iwad01C6InitAllocation.Maybe.create_Nothing())) || (_dafny.areEqual(o, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO)));
    };
    static InitTransition(sessionId) {
      return Iwad01C6InitAllocation.TransId.create_TransId(sessionId, _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"));
    };
    static RootCount(items) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((items).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          _0___accumulator = (_0___accumulator).plus(((_dafny.areEqual(((items)[_dafny.ZERO]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = (items).slice(_dafny.ONE);
          items = _in0;
          continue TAIL_CALL_START;
        }
      }
    };
    static GenuineInitial(m) {
      return ((((((((((_dafny.areEqual((m).dtor_status, Iwad01C6InitAllocation.Status.create_Initialized())) && (!((m).dtor_suspended))) && (_dafny.areEqual((m).dtor_activeItemId, Iwad01C6InitAllocation.Maybe.create_Nothing()))) && (((m).dtor_roundsUsed).isEqualTo(_dafny.ZERO))) && ((_dafny.ZERO).isLessThan(new BigNumber(((m).dtor_sessionId).length)))) && (((m).dtor_revision).isEqualTo(_dafny.ONE))) && (_dafny.areEqual((m).dtor_lastTransition, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.__default.InitTransition((m).dtor_sessionId))))) && ((Iwad01C6InitAllocation.__default.RootCount((m).dtor_items)).isEqualTo(_dafny.ONE))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((m).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((m).dtor_items).length)))) || (!(_dafny.areEqual((((m).dtor_items)[_0_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || ((_dafny.areEqual((((m).dtor_items)[_0_i]).dtor_parentItemId, Iwad01C6InitAllocation.Maybe.create_Nothing())) && (_dafny.areEqual((((m).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_InProgress()))));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((m).dtor_items).length)), true, function (_forall_var_1) {
        let _1_i = _forall_var_1;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_1_i)) && ((_1_i).isLessThan(new BigNumber(((m).dtor_items).length)))) || (!(!_dafny.areEqual((((m).dtor_items)[_1_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || (_dafny.areEqual((((m).dtor_items)[_1_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_Pending())));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((m).dtor_items).length)), true, function (_forall_var_2) {
        let _2_i = _forall_var_2;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_2_i)) && ((_2_i).isLessThan(new BigNumber(((m).dtor_items).length)))) || ((((((((m).dtor_items)[_2_i]).dtor_charged).isEqualTo(_dafny.ZERO)) && (((((m).dtor_items)[_2_i]).dtor_yieldCount).isEqualTo(_dafny.ZERO))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((m).dtor_items)[_2_i]).dtor_expiryCount))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((m).dtor_items)[_2_i]).dtor_renewalCount)));
      }));
    };
    static PredecessorInitial(m) {
      return ((((_dafny.areEqual((m).dtor_status, Iwad01C6InitAllocation.Status.create_Initialized())) && (!((m).dtor_suspended))) && (_dafny.areEqual((m).dtor_activeItemId, Iwad01C6InitAllocation.Maybe.create_Nothing()))) && (((m).dtor_roundsUsed).isEqualTo(_dafny.ZERO))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((m).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((m).dtor_items).length)))) || (((((_dafny.areEqual((((m).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_Pending())) && (((((m).dtor_items)[_0_i]).dtor_charged).isEqualTo(_dafny.ZERO))) && (((((m).dtor_items)[_0_i]).dtor_yieldCount).isEqualTo(_dafny.ZERO))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((m).dtor_items)[_0_i]).dtor_expiryCount))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((m).dtor_items)[_0_i]).dtor_renewalCount)));
      }));
    };
    static RootItem() {
      return Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of());
    };
    static SpecItem(id, deps) {
      return Iwad01C6InitAllocation.Item.create_Item(id, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), deps, _dafny.Seq.of());
    };
    static InitImage(sessionId, specs) {
      return Iwad01C6InitAllocation.Snapshot.create_Snapshot(sessionId, _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.__default.InitTransition(sessionId)), _dafny.Seq.Concat(_dafny.Seq.of(Iwad01C6InitAllocation.__default.RootItem()), specs));
    };
    static StepStamp(sessionId, prevRev, step, targetRev) {
      let _source0 = step;
      {
        if (_source0.is_StepInitialize) {
          return Iwad01C6InitAllocation.TransId.create_TransId(sessionId, _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"));
        }
      }
      {
        if (_source0.is_StepAdvance) {
          let _0_op = (_source0).op;
          return Iwad01C6InitAllocation.TransId.create_TransId(sessionId, (prevRev).plus(_dafny.ONE), _0_op);
        }
      }
      {
        return Iwad01C6InitAllocation.TransId.create_TransId(sessionId, targetRev, _dafny.Seq.UnicodeFromString("restore_snapshot"));
      }
    };
    static RefuseAttempt(m) {
      return m;
    };
    static Lookup(items, id) {
      if ((new BigNumber((items).length)).isEqualTo(_dafny.ZERO)) {
        return Iwad01C6InitAllocation.Maybe.create_Nothing();
      } else {
        let _0_rest = Iwad01C6InitAllocation.__default.Lookup((items).slice(_dafny.ONE), id);
        if ((_0_rest).is_Just) {
          return _0_rest;
        } else if (_dafny.areEqual(((items)[_dafny.ZERO]).dtor_itemId, id)) {
          return Iwad01C6InitAllocation.Maybe.create_Just((items)[_dafny.ZERO]);
        } else {
          return Iwad01C6InitAllocation.Maybe.create_Nothing();
        }
      }
    };
    static DepResolved(m, d) {
      let _source0 = Iwad01C6InitAllocation.__default.Lookup((m).dtor_items, d);
      {
        if (_source0.is_Nothing) {
          return false;
        }
      }
      {
        let _0_t = (_source0).value;
        return Iwad01C6InitAllocation.__default.Disposed((_0_t).dtor_state);
      }
    };
    static Eligible(m, it) {
      return (((Iwad01C6InitAllocation.__default.Continuable((it).dtor_state)) && ((new BigNumber(((it).dtor_blockers).length)).isEqualTo(_dafny.ZERO))) && (_dafny.areEqual((it).dtor_pendingRequestRevision, Iwad01C6InitAllocation.Maybe.create_Nothing()))) && (_dafny.Quantifier(((it).dtor_dependencies).UniqueElements, true, function (_forall_var_0) {
        let _0_d = _forall_var_0;
        return !(_dafny.Seq.contains((it).dtor_dependencies, _0_d)) || (Iwad01C6InitAllocation.__default.DepResolved(m, _0_d));
      }));
    };
    static EligibleCountSeq(m, items) {
      let _0___accumulator = _dafny.ZERO;
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((items).length)).isEqualTo(_dafny.ZERO)) {
          return (_dafny.ZERO).plus(_0___accumulator);
        } else {
          _0___accumulator = (_0___accumulator).plus(((Iwad01C6InitAllocation.__default.Eligible(m, (items)[_dafny.ZERO])) ? (_dafny.ONE) : (_dafny.ZERO)));
          let _in0 = m;
          let _in1 = (items).slice(_dafny.ONE);
          m = _in0;
          items = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static OnlyEligibleId(m, items) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((items).length)).isEqualTo(_dafny.ZERO)) {
          return _dafny.Seq.UnicodeFromString("");
        } else if (Iwad01C6InitAllocation.__default.Eligible(m, (items)[_dafny.ZERO])) {
          return ((items)[_dafny.ZERO]).dtor_itemId;
        } else {
          let _in0 = m;
          let _in1 = (items).slice(_dafny.ONE);
          m = _in0;
          items = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static SelectUnique(m) {
      let _0_n = Iwad01C6InitAllocation.__default.EligibleCountSeq(m, (m).dtor_items);
      if ((_0_n).isEqualTo(_dafny.ZERO)) {
        return Iwad01C6InitAllocation.Decision.create_NoEligible();
      } else if ((_dafny.ONE).isLessThan(_0_n)) {
        return Iwad01C6InitAllocation.Decision.create_Ambiguous(_0_n);
      } else {
        return Iwad01C6InitAllocation.Decision.create_Unique(Iwad01C6InitAllocation.__default.OnlyEligibleId(m, (m).dtor_items));
      }
    };
    static EnsureInitial(enabled, m, st, outcome) {
      if ((st).dtor_attempted) {
        return st;
      } else if (!(enabled)) {
        return st;
      } else if (!(Iwad01C6InitAllocation.__default.GenuineInitial(m))) {
        return st;
      } else {
        let _0_d = Iwad01C6InitAllocation.__default.SelectUnique(m);
        let _source0 = _0_d;
        {
          if (_source0.is_Unique) {
            let _1_id = (_source0).itemId;
            let _source1 = outcome;
            {
              if (_source1.is_SOCommitted) {
                return Iwad01C6InitAllocation.AllocState.create_AllocState(true, Iwad01C6InitAllocation.Maybe.create_Just(_1_id));
              }
            }
            {
              return Iwad01C6InitAllocation.AllocState.create_AllocState(true, (st).dtor_owner);
            }
          }
        }
        {
          if (_source0.is_NoEligible) {
            return Iwad01C6InitAllocation.AllocState.create_AllocState(true, (st).dtor_owner);
          }
        }
        {
          return Iwad01C6InitAllocation.AllocState.create_AllocState(true, (st).dtor_owner);
        }
      }
    };
    static WorkPlaneAdmits(committedOwner) {
      return (committedOwner).is_Just;
    };
    static SyntheticAllPendingRoot() {
      return Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("s"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("s"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of())));
    };
    static SyntheticAllPendingNoRoot() {
      return Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("s"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("s"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of())));
    };
  };

  $module.Status = class Status {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Uninitialized() {
      let $dt = new Status(0);
      return $dt;
    }
    static create_Initialized() {
      let $dt = new Status(1);
      return $dt;
    }
    static create_Terminal() {
      let $dt = new Status(2);
      return $dt;
    }
    get is_Uninitialized() { return this.$tag === 0; }
    get is_Initialized() { return this.$tag === 1; }
    get is_Terminal() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Status.create_Uninitialized();
      yield Status.create_Initialized();
      yield Status.create_Terminal();
    }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.Status.Uninitialized";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.Status.Initialized";
      } else if (this.$tag === 2) {
        return "Iwad01C6InitAllocation.Status.Terminal";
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
      return Iwad01C6InitAllocation.Status.create_Uninitialized();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Status.Default();
        }
      };
    }
  }

  $module.WorkState = class WorkState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Pending() {
      let $dt = new WorkState(0);
      return $dt;
    }
    static create_InProgress() {
      let $dt = new WorkState(1);
      return $dt;
    }
    static create_Blocked() {
      let $dt = new WorkState(2);
      return $dt;
    }
    static create_AwaitingVerification() {
      let $dt = new WorkState(3);
      return $dt;
    }
    static create_Verified() {
      let $dt = new WorkState(4);
      return $dt;
    }
    static create_Attested() {
      let $dt = new WorkState(5);
      return $dt;
    }
    static create_Decomposed() {
      let $dt = new WorkState(6);
      return $dt;
    }
    static create_Withdrawn() {
      let $dt = new WorkState(7);
      return $dt;
    }
    get is_Pending() { return this.$tag === 0; }
    get is_InProgress() { return this.$tag === 1; }
    get is_Blocked() { return this.$tag === 2; }
    get is_AwaitingVerification() { return this.$tag === 3; }
    get is_Verified() { return this.$tag === 4; }
    get is_Attested() { return this.$tag === 5; }
    get is_Decomposed() { return this.$tag === 6; }
    get is_Withdrawn() { return this.$tag === 7; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield WorkState.create_Pending();
      yield WorkState.create_InProgress();
      yield WorkState.create_Blocked();
      yield WorkState.create_AwaitingVerification();
      yield WorkState.create_Verified();
      yield WorkState.create_Attested();
      yield WorkState.create_Decomposed();
      yield WorkState.create_Withdrawn();
    }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.WorkState.Pending";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.WorkState.InProgress";
      } else if (this.$tag === 2) {
        return "Iwad01C6InitAllocation.WorkState.Blocked";
      } else if (this.$tag === 3) {
        return "Iwad01C6InitAllocation.WorkState.AwaitingVerification";
      } else if (this.$tag === 4) {
        return "Iwad01C6InitAllocation.WorkState.Verified";
      } else if (this.$tag === 5) {
        return "Iwad01C6InitAllocation.WorkState.Attested";
      } else if (this.$tag === 6) {
        return "Iwad01C6InitAllocation.WorkState.Decomposed";
      } else if (this.$tag === 7) {
        return "Iwad01C6InitAllocation.WorkState.Withdrawn";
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
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.WorkState.create_Pending();
    }
    static Rtd() {
      return class {
        static get Default() {
          return WorkState.Default();
        }
      };
    }
  }

  $module.Item = class Item {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Item(itemId, parentItemId, state, charged, yieldCount, expiryCount, renewalCount, pendingRequestRevision, dependencies, blockers) {
      let $dt = new Item(0);
      $dt.itemId = itemId;
      $dt.parentItemId = parentItemId;
      $dt.state = state;
      $dt.charged = charged;
      $dt.yieldCount = yieldCount;
      $dt.expiryCount = expiryCount;
      $dt.renewalCount = renewalCount;
      $dt.pendingRequestRevision = pendingRequestRevision;
      $dt.dependencies = dependencies;
      $dt.blockers = blockers;
      return $dt;
    }
    get is_Item() { return this.$tag === 0; }
    get dtor_itemId() { return this.itemId; }
    get dtor_parentItemId() { return this.parentItemId; }
    get dtor_state() { return this.state; }
    get dtor_charged() { return this.charged; }
    get dtor_yieldCount() { return this.yieldCount; }
    get dtor_expiryCount() { return this.expiryCount; }
    get dtor_renewalCount() { return this.renewalCount; }
    get dtor_pendingRequestRevision() { return this.pendingRequestRevision; }
    get dtor_dependencies() { return this.dependencies; }
    get dtor_blockers() { return this.blockers; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.Item.Item" + "(" + this.itemId.toVerbatimString(true) + ", " + _dafny.toString(this.parentItemId) + ", " + _dafny.toString(this.state) + ", " + _dafny.toString(this.charged) + ", " + _dafny.toString(this.yieldCount) + ", " + _dafny.toString(this.expiryCount) + ", " + _dafny.toString(this.renewalCount) + ", " + _dafny.toString(this.pendingRequestRevision) + ", " + _dafny.toString(this.dependencies) + ", " + _dafny.toString(this.blockers) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.itemId, other.itemId) && _dafny.areEqual(this.parentItemId, other.parentItemId) && _dafny.areEqual(this.state, other.state) && _dafny.areEqual(this.charged, other.charged) && _dafny.areEqual(this.yieldCount, other.yieldCount) && _dafny.areEqual(this.expiryCount, other.expiryCount) && _dafny.areEqual(this.renewalCount, other.renewalCount) && _dafny.areEqual(this.pendingRequestRevision, other.pendingRequestRevision) && _dafny.areEqual(this.dependencies, other.dependencies) && _dafny.areEqual(this.blockers, other.blockers);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString(""), Iwad01C6InitAllocation.Maybe.Default(), Iwad01C6InitAllocation.WorkState.Default(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.Default(), Iwad01C6InitAllocation.Maybe.Default(), Iwad01C6InitAllocation.Maybe.Default(), _dafny.Seq.of(), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Item.Default();
        }
      };
    }
  }

  $module.Maybe = class Maybe {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Nothing() {
      let $dt = new Maybe(0);
      return $dt;
    }
    static create_Just(value) {
      let $dt = new Maybe(1);
      $dt.value = value;
      return $dt;
    }
    get is_Nothing() { return this.$tag === 0; }
    get is_Just() { return this.$tag === 1; }
    get dtor_value() { return this.value; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.Maybe.Nothing";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.Maybe.Just" + "(" + _dafny.toString(this.value) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.value, other.value);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.Maybe.create_Nothing();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Maybe.Default();
        }
      };
    }
  }

  $module.TransId = class TransId {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_TransId(sessionId, revision, op) {
      let $dt = new TransId(0);
      $dt.sessionId = sessionId;
      $dt.revision = revision;
      $dt.op = op;
      return $dt;
    }
    get is_TransId() { return this.$tag === 0; }
    get dtor_sessionId() { return this.sessionId; }
    get dtor_revision() { return this.revision; }
    get dtor_op() { return this.op; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.TransId.TransId" + "(" + this.sessionId.toVerbatimString(true) + ", " + _dafny.toString(this.revision) + ", " + this.op.toVerbatimString(true) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.sessionId, other.sessionId) && _dafny.areEqual(this.revision, other.revision) && _dafny.areEqual(this.op, other.op);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString(""), _dafny.ZERO, _dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return TransId.Default();
        }
      };
    }
  }

  $module.Snapshot = class Snapshot {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Snapshot(sessionId, revision, status, suspended, activeItemId, roundsUsed, lastTransition, items) {
      let $dt = new Snapshot(0);
      $dt.sessionId = sessionId;
      $dt.revision = revision;
      $dt.status = status;
      $dt.suspended = suspended;
      $dt.activeItemId = activeItemId;
      $dt.roundsUsed = roundsUsed;
      $dt.lastTransition = lastTransition;
      $dt.items = items;
      return $dt;
    }
    get is_Snapshot() { return this.$tag === 0; }
    get dtor_sessionId() { return this.sessionId; }
    get dtor_revision() { return this.revision; }
    get dtor_status() { return this.status; }
    get dtor_suspended() { return this.suspended; }
    get dtor_activeItemId() { return this.activeItemId; }
    get dtor_roundsUsed() { return this.roundsUsed; }
    get dtor_lastTransition() { return this.lastTransition; }
    get dtor_items() { return this.items; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.Snapshot.Snapshot" + "(" + this.sessionId.toVerbatimString(true) + ", " + _dafny.toString(this.revision) + ", " + _dafny.toString(this.status) + ", " + _dafny.toString(this.suspended) + ", " + _dafny.toString(this.activeItemId) + ", " + _dafny.toString(this.roundsUsed) + ", " + _dafny.toString(this.lastTransition) + ", " + _dafny.toString(this.items) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.sessionId, other.sessionId) && _dafny.areEqual(this.revision, other.revision) && _dafny.areEqual(this.status, other.status) && this.suspended === other.suspended && _dafny.areEqual(this.activeItemId, other.activeItemId) && _dafny.areEqual(this.roundsUsed, other.roundsUsed) && _dafny.areEqual(this.lastTransition, other.lastTransition) && _dafny.areEqual(this.items, other.items);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString(""), _dafny.ZERO, Iwad01C6InitAllocation.Status.Default(), false, Iwad01C6InitAllocation.Maybe.Default(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.Default(), _dafny.Seq.of());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Snapshot.Default();
        }
      };
    }
  }

  $module.CStep = class CStep {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_StepInitialize() {
      let $dt = new CStep(0);
      return $dt;
    }
    static create_StepAdvance(op) {
      let $dt = new CStep(1);
      $dt.op = op;
      return $dt;
    }
    static create_StepRestoreSnapshot() {
      let $dt = new CStep(2);
      return $dt;
    }
    get is_StepInitialize() { return this.$tag === 0; }
    get is_StepAdvance() { return this.$tag === 1; }
    get is_StepRestoreSnapshot() { return this.$tag === 2; }
    get dtor_op() { return this.op; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.CStep.StepInitialize";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.CStep.StepAdvance" + "(" + this.op.toVerbatimString(true) + ")";
      } else if (this.$tag === 2) {
        return "Iwad01C6InitAllocation.CStep.StepRestoreSnapshot";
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
        return other.$tag === 1 && _dafny.areEqual(this.op, other.op);
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.CStep.create_StepInitialize();
    }
    static Rtd() {
      return class {
        static get Default() {
          return CStep.Default();
        }
      };
    }
  }

  $module.Decision = class Decision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoEligible() {
      let $dt = new Decision(0);
      return $dt;
    }
    static create_Ambiguous(count) {
      let $dt = new Decision(1);
      $dt.count = count;
      return $dt;
    }
    static create_Unique(itemId) {
      let $dt = new Decision(2);
      $dt.itemId = itemId;
      return $dt;
    }
    get is_NoEligible() { return this.$tag === 0; }
    get is_Ambiguous() { return this.$tag === 1; }
    get is_Unique() { return this.$tag === 2; }
    get dtor_count() { return this.count; }
    get dtor_itemId() { return this.itemId; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.Decision.NoEligible";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.Decision.Ambiguous" + "(" + _dafny.toString(this.count) + ")";
      } else if (this.$tag === 2) {
        return "Iwad01C6InitAllocation.Decision.Unique" + "(" + this.itemId.toVerbatimString(true) + ")";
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
        return other.$tag === 1 && _dafny.areEqual(this.count, other.count);
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.itemId, other.itemId);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.Decision.create_NoEligible();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Decision.Default();
        }
      };
    }
  }

  $module.SelectOutcome = class SelectOutcome {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_SOCommitted(owner) {
      let $dt = new SelectOutcome(0);
      $dt.owner = owner;
      return $dt;
    }
    static create_SORefused() {
      let $dt = new SelectOutcome(1);
      return $dt;
    }
    get is_SOCommitted() { return this.$tag === 0; }
    get is_SORefused() { return this.$tag === 1; }
    get dtor_owner() { return this.owner; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.SelectOutcome.SOCommitted" + "(" + this.owner.toVerbatimString(true) + ")";
      } else if (this.$tag === 1) {
        return "Iwad01C6InitAllocation.SelectOutcome.SORefused";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.owner, other.owner);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.SelectOutcome.create_SOCommitted(_dafny.Seq.UnicodeFromString(""));
    }
    static Rtd() {
      return class {
        static get Default() {
          return SelectOutcome.Default();
        }
      };
    }
  }

  $module.AllocState = class AllocState {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AllocState(attempted, owner) {
      let $dt = new AllocState(0);
      $dt.attempted = attempted;
      $dt.owner = owner;
      return $dt;
    }
    get is_AllocState() { return this.$tag === 0; }
    get dtor_attempted() { return this.attempted; }
    get dtor_owner() { return this.owner; }
    toString() {
      if (this.$tag === 0) {
        return "Iwad01C6InitAllocation.AllocState.AllocState" + "(" + _dafny.toString(this.attempted) + ", " + _dafny.toString(this.owner) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.attempted === other.attempted && _dafny.areEqual(this.owner, other.owner);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Iwad01C6InitAllocation.AllocState.create_AllocState(false, Iwad01C6InitAllocation.Maybe.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return AllocState.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Iwad01C6InitAllocation
let Iwad01C6Mutants = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Iwad01C6Mutants._default";
    }
    _parentTraits() {
      return [];
    }
    static Guards(s) {
      return ((((_dafny.areEqual((s).dtor_status, Iwad01C6InitAllocation.Status.create_Initialized())) && (!((s).dtor_suspended))) && (_dafny.areEqual((s).dtor_activeItemId, Iwad01C6InitAllocation.Maybe.create_Nothing()))) && (((s).dtor_roundsUsed).isEqualTo(_dafny.ZERO))) && ((_dafny.ZERO).isLessThan(new BigNumber(((s).dtor_sessionId).length)));
    };
    static LastOpIsInitialize(s) {
      let _source0 = (s).dtor_lastTransition;
      {
        if (_source0.is_Nothing) {
          return false;
        }
      }
      {
        let _0_t = (_source0).value;
        return _dafny.areEqual((_0_t).dtor_op, _dafny.Seq.UnicodeFromString("initialize"));
      }
    };
    static M1(s) {
      return Iwad01C6InitAllocation.__default.PredecessorInitial(s);
    };
    static M2(s) {
      return (((Iwad01C6Mutants.__default.Guards(s)) && ((Iwad01C6InitAllocation.__default.RootCount((s).dtor_items)).isEqualTo(_dafny.ONE))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || ((_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_parentItemId, Iwad01C6InitAllocation.Maybe.create_Nothing())) && (_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_InProgress()))));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_1) {
        let _1_i = _forall_var_1;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_1_i)) && ((_1_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(!_dafny.areEqual((((s).dtor_items)[_1_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || (Iwad01C6InitAllocation.__default.Continuable((((s).dtor_items)[_1_i]).dtor_state)));
      }));
    };
    static M3(s) {
      return (((((Iwad01C6Mutants.__default.Guards(s)) && (((s).dtor_revision).isEqualTo(_dafny.ONE))) && ((Iwad01C6InitAllocation.__default.RootCount((s).dtor_items)).isEqualTo(_dafny.ONE))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || ((_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_parentItemId, Iwad01C6InitAllocation.Maybe.create_Nothing())) && (_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_InProgress()))));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_1) {
        let _1_i = _forall_var_1;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_1_i)) && ((_1_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(!_dafny.areEqual((((s).dtor_items)[_1_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || (_dafny.areEqual((((s).dtor_items)[_1_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_Pending())));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_2) {
        let _2_i = _forall_var_2;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_2_i)) && ((_2_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || ((((((((s).dtor_items)[_2_i]).dtor_charged).isEqualTo(_dafny.ZERO)) && (((((s).dtor_items)[_2_i]).dtor_yieldCount).isEqualTo(_dafny.ZERO))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_2_i]).dtor_expiryCount))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_2_i]).dtor_renewalCount)));
      }));
    };
    static M4(s) {
      return ((((((Iwad01C6Mutants.__default.Guards(s)) && (((s).dtor_revision).isEqualTo(_dafny.ONE))) && (Iwad01C6Mutants.__default.LastOpIsInitialize(s))) && ((Iwad01C6InitAllocation.__default.RootCount((s).dtor_items)).isEqualTo(_dafny.ONE))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || ((_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_parentItemId, Iwad01C6InitAllocation.Maybe.create_Nothing())) && (_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_InProgress()))));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_1) {
        let _1_i = _forall_var_1;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_1_i)) && ((_1_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(!_dafny.areEqual((((s).dtor_items)[_1_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || (_dafny.areEqual((((s).dtor_items)[_1_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_Pending())));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_2) {
        let _2_i = _forall_var_2;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_2_i)) && ((_2_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || ((((((((s).dtor_items)[_2_i]).dtor_charged).isEqualTo(_dafny.ZERO)) && (((((s).dtor_items)[_2_i]).dtor_yieldCount).isEqualTo(_dafny.ZERO))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_2_i]).dtor_expiryCount))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_2_i]).dtor_renewalCount)));
      }));
    };
    static M5(s) {
      return (((((Iwad01C6Mutants.__default.Guards(s)) && (((s).dtor_revision).isEqualTo(_dafny.ONE))) && (_dafny.areEqual((s).dtor_lastTransition, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.__default.InitTransition((s).dtor_sessionId))))) && ((Iwad01C6InitAllocation.__default.RootCount((s).dtor_items)).isEqualTo(_dafny.ONE))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_0) {
        let _0_i = _forall_var_0;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || (!(_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_itemId, _dafny.Seq.UnicodeFromString("root"))) || ((_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_parentItemId, Iwad01C6InitAllocation.Maybe.create_Nothing())) && (_dafny.areEqual((((s).dtor_items)[_0_i]).dtor_state, Iwad01C6InitAllocation.WorkState.create_InProgress()))));
      }))) && (_dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, new BigNumber(((s).dtor_items).length)), true, function (_forall_var_1) {
        let _1_i = _forall_var_1;
        return !(((_dafny.ZERO).isLessThanOrEqualTo(_1_i)) && ((_1_i).isLessThan(new BigNumber(((s).dtor_items).length)))) || ((((((((s).dtor_items)[_1_i]).dtor_charged).isEqualTo(_dafny.ZERO)) && (((((s).dtor_items)[_1_i]).dtor_yieldCount).isEqualTo(_dafny.ZERO))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_1_i]).dtor_expiryCount))) && (Iwad01C6InitAllocation.__default.ZeroOpt((((s).dtor_items)[_1_i]).dtor_renewalCount)));
      }));
    };
    static FirstEligible(items, s) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((items).length)).isEqualTo(_dafny.ZERO)) {
          return _dafny.Seq.UnicodeFromString("");
        } else if (Iwad01C6InitAllocation.__default.Eligible(s, (items)[_dafny.ZERO])) {
          return ((items)[_dafny.ZERO]).dtor_itemId;
        } else {
          let _in0 = (items).slice(_dafny.ONE);
          let _in1 = s;
          items = _in0;
          s = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static M6Select(s) {
      let _0_n = Iwad01C6InitAllocation.__default.EligibleCountSeq(s, (s).dtor_items);
      if ((_0_n).isEqualTo(_dafny.ZERO)) {
        return Iwad01C6InitAllocation.Decision.create_NoEligible();
      } else {
        return Iwad01C6InitAllocation.Decision.create_Unique(Iwad01C6Mutants.__default.FirstEligible((s).dtor_items, s));
      }
    };
    static M7Ensure(enabled, s, st, o) {
      if ((st).dtor_attempted) {
        return st;
      } else if (!(enabled)) {
        return st;
      } else if (!(Iwad01C6InitAllocation.__default.GenuineInitial(s))) {
        return st;
      } else {
        let _0_d = Iwad01C6InitAllocation.__default.SelectUnique(s);
        let _source0 = _0_d;
        {
          if (_source0.is_Unique) {
            let _1_id = (_source0).itemId;
            return Iwad01C6InitAllocation.AllocState.create_AllocState(true, Iwad01C6InitAllocation.Maybe.create_Just(_1_id));
          }
        }
        {
          if (_source0.is_NoEligible) {
            return Iwad01C6InitAllocation.AllocState.create_AllocState(true, (st).dtor_owner);
          }
        }
        {
          return Iwad01C6InitAllocation.AllocState.create_AllocState(true, (st).dtor_owner);
        }
      }
    };
  };
  return $module;
})(); // end of module Iwad01C6Mutants
let Iwad01C6MutantHarness = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Iwad01C6MutantHarness._default";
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
    static NatStr(n) {
      let _0___accumulator = _dafny.Seq.of();
      TAIL_CALL_START: while (true) {
        if ((n).isLessThan(new BigNumber(10))) {
          return _dafny.Seq.Concat(Iwad01C6MutantHarness.__default.Digits(n), _0___accumulator);
        } else {
          _0___accumulator = _dafny.Seq.Concat(Iwad01C6MutantHarness.__default.Digits((n).mod(new BigNumber(10))), _0___accumulator);
          let _in0 = _dafny.EuclideanDivision(n, new BigNumber(10));
          n = _in0;
          continue TAIL_CALL_START;
        }
      }
    };
    static Digits(d) {
      if ((d).isEqualTo(_dafny.ZERO)) {
        return _dafny.Seq.UnicodeFromString("0");
      } else if ((d).isEqualTo(_dafny.ONE)) {
        return _dafny.Seq.UnicodeFromString("1");
      } else if ((d).isEqualTo(new BigNumber(2))) {
        return _dafny.Seq.UnicodeFromString("2");
      } else if ((d).isEqualTo(new BigNumber(3))) {
        return _dafny.Seq.UnicodeFromString("3");
      } else if ((d).isEqualTo(new BigNumber(4))) {
        return _dafny.Seq.UnicodeFromString("4");
      } else if ((d).isEqualTo(new BigNumber(5))) {
        return _dafny.Seq.UnicodeFromString("5");
      } else if ((d).isEqualTo(new BigNumber(6))) {
        return _dafny.Seq.UnicodeFromString("6");
      } else if ((d).isEqualTo(new BigNumber(7))) {
        return _dafny.Seq.UnicodeFromString("7");
      } else if ((d).isEqualTo(new BigNumber(8))) {
        return _dafny.Seq.UnicodeFromString("8");
      } else {
        return _dafny.Seq.UnicodeFromString("9");
      }
    };
    static OwnerTag(o) {
      let _source0 = o;
      {
        if (_source0.is_Nothing) {
          return _dafny.Seq.UnicodeFromString("none");
        }
      }
      {
        let _0_id = (_source0).value;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("owner:"), _0_id);
      }
    };
    static SelTag(d) {
      let _source0 = d;
      {
        if (_source0.is_NoEligible) {
          return _dafny.Seq.UnicodeFromString("no_eligible_candidate");
        }
      }
      {
        if (_source0.is_Ambiguous) {
          let _0_n = (_source0).count;
          return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("ambiguous|eligible="), Iwad01C6MutantHarness.__default.NatStr(_0_n));
        }
      }
      {
        let _1_id = (_source0).itemId;
        return _dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("unique|item="), _1_id);
      }
    };
    static MutRow(id, s) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("MUT|id="), id), _dafny.Seq.UnicodeFromString("|base=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6InitAllocation.__default.GenuineInitial(s))), _dafny.Seq.UnicodeFromString("|baseSel=")), Iwad01C6MutantHarness.__default.SelTag(Iwad01C6InitAllocation.__default.SelectUnique(s))), _dafny.Seq.UnicodeFromString("|m1=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6Mutants.__default.M1(s))), _dafny.Seq.UnicodeFromString("|m2=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6Mutants.__default.M2(s))), _dafny.Seq.UnicodeFromString("|m3=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6Mutants.__default.M3(s))), _dafny.Seq.UnicodeFromString("|m4=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6Mutants.__default.M4(s))), _dafny.Seq.UnicodeFromString("|m5=")), Iwad01C6MutantHarness.__default.BoolTag(Iwad01C6Mutants.__default.M5(s))), _dafny.Seq.UnicodeFromString("|m6=")), Iwad01C6MutantHarness.__default.SelTag(Iwad01C6Mutants.__default.M6Select(s)));
    };
    static F4Row(id, s, en, attempted, owner, out) {
      let _0_st = Iwad01C6InitAllocation.AllocState.create_AllocState(attempted, owner);
      let _1_b = Iwad01C6InitAllocation.__default.EnsureInitial(en, s, _0_st, out);
      let _2_x = Iwad01C6Mutants.__default.M7Ensure(en, s, _0_st, out);
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("F4|id="), id), _dafny.Seq.UnicodeFromString("|baseOwner=")), Iwad01C6MutantHarness.__default.OwnerTag((_1_b).dtor_owner)), _dafny.Seq.UnicodeFromString("|m7Owner=")), Iwad01C6MutantHarness.__default.OwnerTag((_2_x).dtor_owner));
    };
    static Main(__noArgsParameter) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("IWAD01C6_MUT_ROWS_BEGIN\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R1"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R2"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-a"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-b"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R3"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), _dafny.Seq.UnicodeFromString("select_item"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R4"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), true, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("restore_snapshot"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R5"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), _dafny.Seq.UnicodeFromString("resume"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R6a"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), _dafny.Seq.UnicodeFromString("quantum_yield"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ONE, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R6b"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), _dafny.ONE, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), _dafny.Seq.UnicodeFromString("record_round"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ONE, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R6c-expiry"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), _dafny.Seq.UnicodeFromString("record_round"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ONE, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ONE), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R6c-renewal"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(4), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(4), _dafny.Seq.UnicodeFromString("select_item"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ONE, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ONE), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ONE), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R7a"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), Iwad01C6InitAllocation.Status.create_Initialized(), true, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), _dafny.Seq.UnicodeFromString("suspend"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R7b"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), Iwad01C6InitAllocation.Status.create_Terminal(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(2), _dafny.Seq.UnicodeFromString("cancel"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R8a"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-a"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("spec-b")), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-b"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R8b"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-a"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("spec-b")), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-b"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R8c"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), _dafny.Seq.UnicodeFromString("quantum_yield"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_Blocked(), _dafny.ZERO, _dafny.ONE, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of(_dafny.Seq.UnicodeFromString("external-dep"))))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("R8d"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), new BigNumber(3), _dafny.Seq.UnicodeFromString("request_verification"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_AwaitingVerification(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(new BigNumber(3)), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-foreign"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("other-session"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-null"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-bare"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-wrongrev"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c6"), new BigNumber(2), _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-suffix"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-restore"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, _dafny.Seq.UnicodeFromString("restore_snapshot"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-empty"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-nonroot-inprogress"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-x"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-duplicate-root"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.MutRow(_dafny.Seq.UnicodeFromString("SYN-tampered-session"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("attacker-session"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c6"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.F4Row(_dafny.Seq.UnicodeFromString("F4-REFUSED"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))), true, false, Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.SelectOutcome.create_SORefused())).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.F4Row(_dafny.Seq.UnicodeFromString("F4-DISABLED"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))), false, false, Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.SelectOutcome.create_SOCommitted(_dafny.Seq.UnicodeFromString("root")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.F4Row(_dafny.Seq.UnicodeFromString("F4-DUPLICATE"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))), true, true, Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.SelectOutcome.create_SOCommitted(_dafny.Seq.UnicodeFromString("root")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.F4Row(_dafny.Seq.UnicodeFromString("F4-NONUNIQUE"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-a"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()), Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("spec-b"), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.Seq.UnicodeFromString("root")), Iwad01C6InitAllocation.WorkState.create_Pending(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))), true, false, Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.SelectOutcome.create_SOCommitted(_dafny.Seq.UnicodeFromString("root")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((Iwad01C6MutantHarness.__default.F4Row(_dafny.Seq.UnicodeFromString("F4-COMMITTED"), Iwad01C6InitAllocation.Snapshot.create_Snapshot(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, Iwad01C6InitAllocation.Status.create_Initialized(), false, Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(Iwad01C6InitAllocation.TransId.create_TransId(_dafny.Seq.UnicodeFromString("session-iwad-c5"), _dafny.ONE, _dafny.Seq.UnicodeFromString("initialize"))), _dafny.Seq.of(Iwad01C6InitAllocation.Item.create_Item(_dafny.Seq.UnicodeFromString("root"), Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.WorkState.create_InProgress(), _dafny.ZERO, _dafny.ZERO, Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Just(_dafny.ZERO), Iwad01C6InitAllocation.Maybe.create_Nothing(), _dafny.Seq.of(), _dafny.Seq.of()))), true, false, Iwad01C6InitAllocation.Maybe.create_Nothing(), Iwad01C6InitAllocation.SelectOutcome.create_SOCommitted(_dafny.Seq.UnicodeFromString("root")))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("IWAD01C6_MUT_ROWS_END\n")).toVerbatimString(false));
      return;
    }
  };
  return $module;
})(); // end of module Iwad01C6MutantHarness
let _module = (function() {
  let $module = {};

  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => Iwad01C6MutantHarness.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
