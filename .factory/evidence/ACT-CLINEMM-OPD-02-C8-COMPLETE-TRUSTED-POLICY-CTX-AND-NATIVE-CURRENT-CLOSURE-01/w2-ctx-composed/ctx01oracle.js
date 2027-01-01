// Dafny program ctx01c1.correspondence-harness.dfy compiled into JavaScript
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
    static BoolToken(b) {
      if (b) {
        return _dafny.Seq.UnicodeFromString("true");
      } else {
        return _dafny.Seq.UnicodeFromString("false");
      }
    };
    static CompletenessToken(c) {
      let _source0 = c;
      {
        if (_source0.is_CvgComplete) {
          return _dafny.Seq.UnicodeFromString("complete");
        }
      }
      {
        if (_source0.is_CvgPartial) {
          return _dafny.Seq.UnicodeFromString("partial");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("unavailable");
      }
    };
    static CoverageToken(c) {
      let _source0 = c;
      {
        if (_source0.is_CovAvailable) {
          return _dafny.Seq.UnicodeFromString("available");
        }
      }
      {
        if (_source0.is_CovPartial) {
          return _dafny.Seq.UnicodeFromString("partial");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("unavailable");
      }
    };
    static PrintOpt(x) {
      let _source0 = x;
      Lmatch0: {
        {
          if (_source0.is_NoNat) {
            process.stdout.write((_dafny.Seq.UnicodeFromString("null")).toVerbatimString(false));
            break Lmatch0;
          }
        }
        {
          let _0_v = (_source0).v;
          process.stdout.write(_dafny.toString(_0_v));
        }
      }
      return;
    }
    static EmitRow(name, step, a) {
      let _0_p;
      _0_p = _module.__default.Project(a);
      let _1_s;
      _1_s = _module.__default.ScanOrder((a).dtor_order, (a).dtor_occurrences);
      let _2_fk;
      _2_fk = _module.__default.FinalKey(a);
      let _3_hasFinal;
      _3_hasFinal = (!_dafny.areEqual(_2_fk, _module.OptNat.create_NoNat())) && (((a).dtor_occurrences).contains(_module.__default.Val(_2_fk)));
      let _4_finalCap;
      if (_3_hasFinal) {
        _4_finalCap = (((a).dtor_occurrences).get(_module.__default.Val(_2_fk))).dtor_capacity;
      } else {
        _4_finalCap = _module.OptNat.create_NoNat();
      }
      let _5_finalModel;
      if (_3_hasFinal) {
        _5_finalModel = (((a).dtor_occurrences).get(_module.__default.Val(_2_fk))).dtor_modelId;
      } else {
        _5_finalModel = _module.OptNat.create_NoNat();
      }
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(step));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.CompletenessToken((_0_p).dtor_coverage)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_0_p).dtor_overflow));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_0_p).dtor_logicalRequests));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.CoverageToken((_0_p).dtor_logicalRequestsCoverage)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken((_0_p).dtor_reportedInputPresent)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      if ((_0_p).dtor_reportedInputPresent) {
        process.stdout.write(_dafny.toString((_0_p).dtor_reportedInputTotal));
      } else {
        process.stdout.write((_dafny.Seq.UnicodeFromString("null")).toVerbatimString(false));
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.CoverageToken((_0_p).dtor_occupancyCoverage)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_finalValue);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_lastValue);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_peakValue);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_peakKey);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_0_p).dtor_knownOccupancy));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString((_0_p).dtor_unknownOccupancy));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.CoverageToken((_0_p).dtor_capacityCoverage)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_capacityValue);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken((_0_p).dtor_compositionPresent)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      if ((_0_p).dtor_compositionPresent) {
        process.stdout.write(_dafny.toString((_0_p).dtor_compositionTokens));
      } else {
        process.stdout.write((_dafny.Seq.UnicodeFromString("null")).toVerbatimString(false));
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.CoverageToken((_0_p).dtor_compactionCoverage)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_0_p).dtor_committedCount);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt(_4_finalCap);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt(_5_finalModel);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_1_s).dtor_lastKnownModel);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_1_s).dtor_lastKnownCap);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_1_s).dtor_peakModel);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_1_s).dtor_peakCap);
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      _module.__default.PrintOpt((_1_s).dtor_lastCapModel);
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitTrace(name, log) {
      let _0_a;
      _0_a = _module.__default.EmptyAcc();
      _module.__default.EmitRow(name, _dafny.ZERO, _0_a);
      let _1_i;
      _1_i = _dafny.ZERO;
      while ((_1_i).isLessThan(new BigNumber((log).length))) {
        _0_a = _module.__default.Admit(_0_a, (log)[_1_i]);
        _1_i = (_1_i).plus(_dafny.ONE);
        _module.__default.EmitRow(name, _1_i, _0_a);
      }
      return;
    }
    static EmitFoldRow(name, log) {
      let _0_a;
      _0_a = _module.__default.Fold(_module.__default.EmptyAcc(), log);
      _module.__default.EmitRow(name, new BigNumber((log).length), _0_a);
      return;
    }
    static EmitCutTrace(name, log, late) {
      let _0_a;
      _0_a = _module.__default.Fold(_module.__default.EmptyAcc(), log);
      let _1_c1;
      _1_c1 = _module.__default.Cut(_module.Lifecycle.create_Live(_0_a));
      let _2_a1;
      let _source0 = (_1_c1).dtor_life;
      Lmatch0: {
        {
          if (_source0.is_Live) {
            let _3_x = (_source0).acc;
            _2_a1 = _3_x;
            break Lmatch0;
          }
        }
        {
          let _4_x = (_source0).acc;
          _2_a1 = _4_x;
        }
      }
      _module.__default.EmitRow(name, _dafny.ONE, _2_a1);
      let _5_l2;
      _5_l2 = _module.__default.Intake((_1_c1).dtor_life, late);
      let _6_a2;
      let _source1 = _5_l2;
      Lmatch1: {
        {
          if (_source1.is_Live) {
            let _7_x = (_source1).acc;
            _6_a2 = _7_x;
            break Lmatch1;
          }
        }
        {
          let _8_x = (_source1).acc;
          _6_a2 = _8_x;
        }
      }
      _module.__default.EmitRow(name, new BigNumber(2), _6_a2);
      let _9_c2;
      _9_c2 = _module.__default.Cut(_5_l2);
      let _10_a3;
      let _source2 = (_9_c2).dtor_life;
      Lmatch2: {
        {
          if (_source2.is_Live) {
            let _11_x = (_source2).acc;
            _10_a3 = _11_x;
            break Lmatch2;
          }
        }
        {
          let _12_x = (_source2).acc;
          _10_a3 = _12_x;
        }
      }
      _module.__default.EmitRow(name, new BigNumber(3), _10_a3);
      return;
    }
    static EmitCompactionRow(name, log, compIds) {
      let _0_a;
      _0_a = _module.__default.Fold(_module.__default.EmptyAcc(), log);
      let _1_i;
      _1_i = _dafny.ZERO;
      while ((_1_i).isLessThan(new BigNumber((compIds).length))) {
        _0_a = _module.__default.RecordCompaction(_0_a, (compIds)[_1_i]);
        _1_i = (_1_i).plus(_dafny.ONE);
      }
      _module.__default.EmitRow(name, new BigNumber((log).length), _0_a);
      return;
    }
    static EmitArithmetic(name, value, capacity) {
      let _0_pct;
      _0_pct = _module.__default.OccupancyPercentage(value, capacity);
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(value));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(capacity));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_0_pct));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.BarFill(_0_pct)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken(_module.__default.OverWindow(value, capacity))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static Ob(key, reportedInput, authState, authAttempts, authValue, capacity, modelId, composition, isFinal) {
      return _module.Observation.create_Observation(key, reportedInput, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), composition, authState, authAttempts, authValue, capacity, modelId, true, isFinal);
    };
    static ObUnidentified(key, reportedInput, authState, authAttempts, authValue, capacity, modelId) {
      return _module.Observation.create_Observation(key, reportedInput, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), authState, authAttempts, authValue, capacity, modelId, false, false);
    };
    static EmitPeekTrace(name, o1, o2) {
      let _0_a;
      _0_a = _module.__default.EmptyAcc();
      _0_a = _module.__default.Admit(_0_a, o1);
      _module.__default.EmitRow(name, _dafny.ONE, _0_a);
      let _1_p;
      _1_p = _module.__default.Peek(_module.Lifecycle.create_Live(_0_a));
      _module.__default.EmitRow(name, new BigNumber(2), _0_a);
      _0_a = _module.__default.Admit(_0_a, o2);
      _module.__default.EmitRow(name, new BigNumber(3), _0_a);
      let _2_c;
      _2_c = _module.__default.Cut(_module.Lifecycle.create_Live(_0_a));
      let _3_af;
      let _source0 = (_2_c).dtor_life;
      Lmatch0: {
        {
          if (_source0.is_Live) {
            let _4_x = (_source0).acc;
            _3_af = _4_x;
            break Lmatch0;
          }
        }
        {
          let _5_x = (_source0).acc;
          _3_af = _5_x;
        }
      }
      _module.__default.EmitRow(name, new BigNumber(4), _3_af);
      return;
    }
    static Many(n) {
      return _dafny.Seq.Create(n, ((_0_n) => function (_1_i) {
        return _module.__default.Ob((_1_i).plus(_dafny.ONE), _module.OptNat.create_SomeNat(new BigNumber(10)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false);
      })(n));
    };
    static EmitRegistryTrace(nameA, nameB, sA, sB, oA, oB) {
      let _0_reg;
      _0_reg = _dafny.Map.Empty.slice();
      _0_reg = _module.__default.ScopeIntake(_0_reg, sA, oA);
      _0_reg = _module.__default.ScopeIntake(_0_reg, sB, oB);
      let _1_aA;
      let _source0 = (_0_reg).get(sA);
      Lmatch0: {
        {
          if (_source0.is_Live) {
            let _2_x = (_source0).acc;
            _1_aA = _2_x;
            break Lmatch0;
          }
        }
        {
          let _3_x = (_source0).acc;
          _1_aA = _3_x;
        }
      }
      _module.__default.EmitRow(nameA, _dafny.ONE, _1_aA);
      let _4_aB;
      let _source1 = (_0_reg).get(sB);
      Lmatch1: {
        {
          if (_source1.is_Live) {
            let _5_x = (_source1).acc;
            _4_aB = _5_x;
            break Lmatch1;
          }
        }
        {
          let _6_x = (_source1).acc;
          _4_aB = _6_x;
        }
      }
      _module.__default.EmitRow(nameB, _dafny.ONE, _4_aB);
      return;
    }
    static EmitCutLateTrace(nameA, nameB, sA, sB, oA, oLate, oB) {
      let _0_reg;
      _0_reg = _dafny.Map.Empty.slice();
      _0_reg = _module.__default.ScopeIntake(_0_reg, sA, oA);
      _0_reg = _module.__default.ScopeIntake(_0_reg, sB, oB);
      _0_reg = _module.__default.ScopeCut(_0_reg, sA);
      _0_reg = _module.__default.ScopeIntake(_0_reg, sA, oLate);
      let _1_aA;
      let _source0 = (_0_reg).get(sA);
      Lmatch0: {
        {
          if (_source0.is_Live) {
            let _2_x = (_source0).acc;
            _1_aA = _2_x;
            break Lmatch0;
          }
        }
        {
          let _3_x = (_source0).acc;
          _1_aA = _3_x;
        }
      }
      _module.__default.EmitRow(nameA, _dafny.ONE, _1_aA);
      let _4_aB;
      let _source1 = (_0_reg).get(sB);
      Lmatch1: {
        {
          if (_source1.is_Live) {
            let _5_x = (_source1).acc;
            _4_aB = _5_x;
            break Lmatch1;
          }
        }
        {
          let _6_x = (_source1).acc;
          _4_aB = _6_x;
        }
      }
      _module.__default.EmitRow(nameB, _dafny.ONE, _4_aB);
      return;
    }
    static Good(key) {
      return _module.__default.Ob(key, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false);
    };
    static Denied(key) {
      return _module.__default.Ob(key, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__UNKNOWN, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false);
    };
    static Absent(key, reported) {
      return _module.__default.Ob(key, reported, _module.__default.AUTH__ABSENT, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false);
    };
    static Main(__noArgsParameter) {
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q01"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(200)), _module.__default.AUTH__ABSENT, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitCutTrace(_dafny.Seq.UnicodeFromString("Q02"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(999)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false));
      _module.__default.EmitPeekTrace(_dafny.Seq.UnicodeFromString("Q03"), _module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(999)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q04"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__ABSENT, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false), _module.__default.Ob(_dafny.ONE, _module.OptNat.create_NoNat(), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitCutTrace(_dafny.Seq.UnicodeFromString("Q05"), _dafny.Seq.of(), _module.__default.Good(_dafny.ONE));
      _module.__default.EmitFoldRow(_dafny.Seq.UnicodeFromString("Q06"), _module.__default.Many(new BigNumber(4097)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q09"), _dafny.Seq.of(_module.__default.ObUnidentified(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)))));
      _module.__default.EmitCompactionRow(_dafny.Seq.UnicodeFromString("Q11A"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)), _dafny.Seq.of(new BigNumber(7), new BigNumber(7), new BigNumber(8)));
      _module.__default.EmitCompactionRow(_dafny.Seq.UnicodeFromString("Q11B"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)), _dafny.Seq.of(_dafny.ZERO));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12A"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12B"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__KNOWN, new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12C"), _dafny.Seq.of(_module.__default.Absent(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)))));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12D"), _dafny.Seq.of(_module.__default.Denied(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12E"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12F"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(_dafny.ZERO), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q12G"), _dafny.Seq.of(_module.__default.Absent(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(170)))));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q13A"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE), _module.__default.Good(new BigNumber(2))));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q13B"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE), _module.__default.Good(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q14A"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_NoNat(), _module.__default.AUTH__ABSENT, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false), _module.__default.Ob(_dafny.ONE, _module.OptNat.create_NoNat(), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q14B"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE), _module.__default.Ob(_dafny.ONE, _module.OptNat.create_NoNat(), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(95)), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitFoldRow(_dafny.Seq.UnicodeFromString("Q15A"), _module.__default.Many(new BigNumber(4095)));
      _module.__default.EmitFoldRow(_dafny.Seq.UnicodeFromString("Q15B"), _module.__default.Many(new BigNumber(4096)));
      _module.__default.EmitFoldRow(_dafny.Seq.UnicodeFromString("Q15C"), _module.__default.Many(new BigNumber(4097)));
      _module.__default.EmitRegistryTrace(_dafny.Seq.UnicodeFromString("Q16A"), _dafny.Seq.UnicodeFromString("Q16B"), new BigNumber(11), new BigNumber(12), _module.__default.Good(_dafny.ONE), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(200)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(80)), _module.OptNat.create_SomeNat(new BigNumber(400)), _module.OptNat.create_SomeNat(new BigNumber(9)), _module.OptNat.create_NoNat(), false));
      _module.__default.EmitRegistryTrace(_dafny.Seq.UnicodeFromString("Q16C"), _dafny.Seq.UnicodeFromString("Q16D"), _module.__default.ScopeKey(new BigNumber(31), _dafny.ONE), _module.__default.ScopeKey(new BigNumber(31), new BigNumber(2)), _module.__default.Good(_dafny.ONE), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(200)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(80)), _module.OptNat.create_SomeNat(new BigNumber(400)), _module.OptNat.create_SomeNat(new BigNumber(9)), _module.OptNat.create_NoNat(), false));
      _module.__default.EmitCutLateTrace(_dafny.Seq.UnicodeFromString("Q16E"), _dafny.Seq.UnicodeFromString("Q16F"), _module.__default.ScopeKey(new BigNumber(32), _dafny.ONE), _module.__default.ScopeKey(new BigNumber(32), new BigNumber(2)), _module.__default.Good(_dafny.ONE), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(999)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false), _module.__default.Ob(new BigNumber(3), _module.OptNat.create_SomeNat(new BigNumber(300)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(70)), _module.OptNat.create_SomeNat(new BigNumber(350)), _module.OptNat.create_SomeNat(new BigNumber(8)), _module.OptNat.create_NoNat(), false));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q17A"), _dafny.Seq.of(_module.__default.Absent(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100))), _module.__default.Absent(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(150))), _module.__default.Absent(new BigNumber(3), _module.OptNat.create_SomeNat(new BigNumber(200)))));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q17B"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(170)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q17C"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(170)), _module.__default.AUTH__KNOWN, new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q17D"), _dafny.Seq.of(_module.__default.Absent(_dafny.ONE, _module.OptNat.create_SomeNat(_dafny.ZERO))));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q18A"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q18B"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(80)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), false), _module.__default.Ob(new BigNumber(2), _module.OptNat.create_SomeNat(new BigNumber(150)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(1000)), _module.OptNat.create_SomeNat(new BigNumber(8)), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q18C"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q18D"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE), _module.__default.Denied(new BigNumber(2))));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19A"), new BigNumber(90), new BigNumber(500));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19B"), new BigNumber(500), new BigNumber(500));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19C"), new BigNumber(1000), new BigNumber(500));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19D"), new BigNumber(90), _dafny.ZERO);
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19E"), _dafny.ONE, new BigNumber(3));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19F"), _dafny.ZERO, new BigNumber(500));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19G"), new BigNumber(9007199254740991), new BigNumber(9007199254740991));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19H"), new BigNumber(499), new BigNumber(500));
      _module.__default.EmitArithmetic(_dafny.Seq.UnicodeFromString("Q19I"), new BigNumber(500), new BigNumber(499));
      _module.__default.EmitCompactionRow(_dafny.Seq.UnicodeFromString("Q20A"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)), _dafny.Seq.of(new BigNumber(5)));
      _module.__default.EmitCompactionRow(_dafny.Seq.UnicodeFromString("Q20B"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)), _dafny.Seq.of(new BigNumber(5), new BigNumber(5)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q20C"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q23A"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__ABSENT, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_SomeNat(new BigNumber(120)), false)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q23B"), _dafny.Seq.of(_module.__default.Good(_dafny.ONE)));
      _module.__default.EmitTrace(_dafny.Seq.UnicodeFromString("Q24"), _dafny.Seq.of(_module.__default.Ob(_dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(100)), _module.__default.AUTH__SINGLE, _dafny.ONE, _module.OptNat.create_SomeNat(new BigNumber(90)), _module.OptNat.create_SomeNat(new BigNumber(500)), _module.OptNat.create_SomeNat(new BigNumber(7)), _module.OptNat.create_NoNat(), true)));
      return;
    }
    static Val(x) {
      let _source0 = x;
      {
        if (_source0.is_NoNat) {
          return _dafny.ZERO;
        }
      }
      {
        let _0_v = (_source0).v;
        return _0_v;
      }
    };
    static Pos(x) {
      let _source0 = x;
      {
        if (_source0.is_NoNat) {
          return false;
        }
      }
      {
        let _0_v = (_source0).v;
        return (_dafny.ZERO).isLessThan(_0_v);
      }
    };
    static ReadAuthority(state, attempts, value) {
      if ((state).isEqualTo(_dafny.ZERO)) {
        return _module.Reading.create_ReadingAbsent();
      } else if ((state).isEqualTo(new BigNumber(3))) {
        return _module.Reading.create_ReadingDenied();
      } else if ((state).isEqualTo(_dafny.ONE)) {
        if (!(attempts).isEqualTo(_dafny.ONE)) {
          return _module.Reading.create_ReadingDenied();
        } else if (!(_module.__default.Pos(value))) {
          return _module.Reading.create_ReadingDenied();
        } else {
          return _module.Reading.create_ReadingKnown(_module.__default.Val(value));
        }
      } else if ((state).isEqualTo(new BigNumber(2))) {
        if ((attempts).isEqualTo(_dafny.ONE)) {
          return _module.Reading.create_ReadingDenied();
        } else if (!(_module.__default.Pos(value))) {
          return _module.Reading.create_ReadingDenied();
        } else {
          return _module.Reading.create_ReadingKnown(_module.__default.Val(value));
        }
      } else {
        return _module.Reading.create_ReadingDenied();
      }
    };
    static EmptyAcc() {
      return _module.Acc.create_Acc(_dafny.Map.Empty.slice(), _dafny.Seq.of(), _dafny.ZERO, false, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _dafny.Set.fromElements(), _dafny.ZERO, _dafny.ZERO, false, false);
    };
    static MergeCount(cur, value, contested) {
      if (_dafny.areEqual(value, _module.OptNat.create_NoNat())) {
        return _dafny.Tuple.of(cur, contested);
      } else if (_dafny.areEqual(cur, _module.OptNat.create_NoNat())) {
        return _dafny.Tuple.of(value, contested);
      } else if (_dafny.areEqual(cur, value)) {
        return _dafny.Tuple.of(cur, contested);
      } else {
        return _dafny.Tuple.of(cur, true);
      }
    };
    static MergeCapacity(rec, cap) {
      if (!(_module.__default.Pos(cap))) {
        return rec;
      } else if (_dafny.areEqual((rec).dtor_capacity, _module.OptNat.create_NoNat())) {
        let _0_dt__update__tmp_h0 = rec;
        let _1_dt__update_hcapacity_h0 = cap;
        return _module.Record.create_Record((_0_dt__update__tmp_h0).dtor_reportedInput, (_0_dt__update__tmp_h0).dtor_cacheRead, (_0_dt__update__tmp_h0).dtor_cacheWrite, (_0_dt__update__tmp_h0).dtor_composition, (_0_dt__update__tmp_h0).dtor_occupancy, (_0_dt__update__tmp_h0).dtor_occupancyDenied, _1_dt__update_hcapacity_h0, (_0_dt__update__tmp_h0).dtor_modelId, (_0_dt__update__tmp_h0).dtor_contested, (_0_dt__update__tmp_h0).dtor_identified);
      } else if (!_dafny.areEqual((rec).dtor_capacity, cap)) {
        let _2_dt__update__tmp_h1 = rec;
        let _3_dt__update_hcontested_h0 = true;
        return _module.Record.create_Record((_2_dt__update__tmp_h1).dtor_reportedInput, (_2_dt__update__tmp_h1).dtor_cacheRead, (_2_dt__update__tmp_h1).dtor_cacheWrite, (_2_dt__update__tmp_h1).dtor_composition, (_2_dt__update__tmp_h1).dtor_occupancy, (_2_dt__update__tmp_h1).dtor_occupancyDenied, (_2_dt__update__tmp_h1).dtor_capacity, (_2_dt__update__tmp_h1).dtor_modelId, _3_dt__update_hcontested_h0, (_2_dt__update__tmp_h1).dtor_identified);
      } else {
        return rec;
      }
    };
    static MergeModel(rec, mid) {
      if (!(_module.__default.Pos(mid))) {
        return rec;
      } else if (_dafny.areEqual((rec).dtor_modelId, _module.OptNat.create_NoNat())) {
        let _0_dt__update__tmp_h0 = rec;
        let _1_dt__update_hmodelId_h0 = mid;
        return _module.Record.create_Record((_0_dt__update__tmp_h0).dtor_reportedInput, (_0_dt__update__tmp_h0).dtor_cacheRead, (_0_dt__update__tmp_h0).dtor_cacheWrite, (_0_dt__update__tmp_h0).dtor_composition, (_0_dt__update__tmp_h0).dtor_occupancy, (_0_dt__update__tmp_h0).dtor_occupancyDenied, (_0_dt__update__tmp_h0).dtor_capacity, _1_dt__update_hmodelId_h0, (_0_dt__update__tmp_h0).dtor_contested, (_0_dt__update__tmp_h0).dtor_identified);
      } else if (!_dafny.areEqual((rec).dtor_modelId, mid)) {
        let _2_dt__update__tmp_h1 = rec;
        let _3_dt__update_hcontested_h0 = true;
        return _module.Record.create_Record((_2_dt__update__tmp_h1).dtor_reportedInput, (_2_dt__update__tmp_h1).dtor_cacheRead, (_2_dt__update__tmp_h1).dtor_cacheWrite, (_2_dt__update__tmp_h1).dtor_composition, (_2_dt__update__tmp_h1).dtor_occupancy, (_2_dt__update__tmp_h1).dtor_occupancyDenied, (_2_dt__update__tmp_h1).dtor_capacity, (_2_dt__update__tmp_h1).dtor_modelId, _3_dt__update_hcontested_h0, (_2_dt__update__tmp_h1).dtor_identified);
      } else {
        return rec;
      }
    };
    static MergeOccupancy(rec, o) {
      let _source0 = _module.__default.ReadAuthority((o).dtor_authState, (o).dtor_authAttempts, (o).dtor_authValue);
      {
        if (_source0.is_ReadingAbsent) {
          return rec;
        }
      }
      {
        if (_source0.is_ReadingKnown) {
          let _0_value = (_source0).value;
          if ((_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && (!((rec).dtor_occupancyDenied))) {
            let _1_dt__update__tmp_h0 = rec;
            let _2_dt__update_hoccupancy_h0 = _module.OptNat.create_SomeNat(_0_value);
            return _module.Record.create_Record((_1_dt__update__tmp_h0).dtor_reportedInput, (_1_dt__update__tmp_h0).dtor_cacheRead, (_1_dt__update__tmp_h0).dtor_cacheWrite, (_1_dt__update__tmp_h0).dtor_composition, _2_dt__update_hoccupancy_h0, (_1_dt__update__tmp_h0).dtor_occupancyDenied, (_1_dt__update__tmp_h0).dtor_capacity, (_1_dt__update__tmp_h0).dtor_modelId, (_1_dt__update__tmp_h0).dtor_contested, (_1_dt__update__tmp_h0).dtor_identified);
          } else if ((!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && (!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_SomeNat(_0_value)))) {
            let _3_dt__update__tmp_h1 = rec;
            let _4_dt__update_hcontested_h0 = true;
            return _module.Record.create_Record((_3_dt__update__tmp_h1).dtor_reportedInput, (_3_dt__update__tmp_h1).dtor_cacheRead, (_3_dt__update__tmp_h1).dtor_cacheWrite, (_3_dt__update__tmp_h1).dtor_composition, (_3_dt__update__tmp_h1).dtor_occupancy, (_3_dt__update__tmp_h1).dtor_occupancyDenied, (_3_dt__update__tmp_h1).dtor_capacity, (_3_dt__update__tmp_h1).dtor_modelId, _4_dt__update_hcontested_h0, (_3_dt__update__tmp_h1).dtor_identified);
          } else {
            return rec;
          }
        }
      }
      {
        if ((_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && (!((rec).dtor_occupancyDenied))) {
          let _5_dt__update__tmp_h2 = rec;
          let _6_dt__update_hoccupancyDenied_h0 = true;
          return _module.Record.create_Record((_5_dt__update__tmp_h2).dtor_reportedInput, (_5_dt__update__tmp_h2).dtor_cacheRead, (_5_dt__update__tmp_h2).dtor_cacheWrite, (_5_dt__update__tmp_h2).dtor_composition, (_5_dt__update__tmp_h2).dtor_occupancy, _6_dt__update_hoccupancyDenied_h0, (_5_dt__update__tmp_h2).dtor_capacity, (_5_dt__update__tmp_h2).dtor_modelId, (_5_dt__update__tmp_h2).dtor_contested, (_5_dt__update__tmp_h2).dtor_identified);
        } else if (!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) {
          let _7_dt__update__tmp_h3 = rec;
          let _8_dt__update_hcontested_h1 = true;
          return _module.Record.create_Record((_7_dt__update__tmp_h3).dtor_reportedInput, (_7_dt__update__tmp_h3).dtor_cacheRead, (_7_dt__update__tmp_h3).dtor_cacheWrite, (_7_dt__update__tmp_h3).dtor_composition, (_7_dt__update__tmp_h3).dtor_occupancy, (_7_dt__update__tmp_h3).dtor_occupancyDenied, (_7_dt__update__tmp_h3).dtor_capacity, (_7_dt__update__tmp_h3).dtor_modelId, _8_dt__update_hcontested_h1, (_7_dt__update__tmp_h3).dtor_identified);
        } else {
          return rec;
        }
      }
    };
    static Merge(rec, o) {
      let _0_a = _module.__default.MergeCount((rec).dtor_reportedInput, (o).dtor_reportedInput, (rec).dtor_contested);
      let _1_b = _module.__default.MergeCount((rec).dtor_cacheRead, (o).dtor_cacheRead, (_0_a)[1]);
      let _2_c = _module.__default.MergeCount((rec).dtor_cacheWrite, (o).dtor_cacheWrite, (_1_b)[1]);
      let _3_d = _module.__default.MergeCount((rec).dtor_composition, (o).dtor_composition, (_2_c)[1]);
      let _4_r0 = function (_pat_let0_0) {
        return function (_5_dt__update__tmp_h0) {
          return function (_pat_let1_0) {
            return function (_6_dt__update_hcontested_h0) {
              return function (_pat_let2_0) {
                return function (_7_dt__update_hcomposition_h0) {
                  return function (_pat_let3_0) {
                    return function (_8_dt__update_hcacheWrite_h0) {
                      return function (_pat_let4_0) {
                        return function (_9_dt__update_hcacheRead_h0) {
                          return function (_pat_let5_0) {
                            return function (_10_dt__update_hreportedInput_h0) {
                              return _module.Record.create_Record(_10_dt__update_hreportedInput_h0, _9_dt__update_hcacheRead_h0, _8_dt__update_hcacheWrite_h0, _7_dt__update_hcomposition_h0, (_5_dt__update__tmp_h0).dtor_occupancy, (_5_dt__update__tmp_h0).dtor_occupancyDenied, (_5_dt__update__tmp_h0).dtor_capacity, (_5_dt__update__tmp_h0).dtor_modelId, _6_dt__update_hcontested_h0, (_5_dt__update__tmp_h0).dtor_identified);
                            }(_pat_let5_0);
                          }((_0_a)[0]);
                        }(_pat_let4_0);
                      }((_1_b)[0]);
                    }(_pat_let3_0);
                  }((_2_c)[0]);
                }(_pat_let2_0);
              }((_3_d)[0]);
            }(_pat_let1_0);
          }((_3_d)[1]);
        }(_pat_let0_0);
      }(rec);
      let _11_r1 = _module.__default.MergeCapacity(_4_r0, (o).dtor_capacity);
      let _12_r2 = _module.__default.MergeModel(_11_r1, (o).dtor_modelId);
      return _module.__default.MergeOccupancy(_12_r2, o);
    };
    static FreshRecord(o) {
      return _module.Record.create_Record(_module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), false, (o).dtor_identified);
    };
    static Admit(a, o) {
      if ((a).dtor_frozen) {
        return a;
      } else if (((o).dtor_key).isEqualTo(_dafny.ZERO)) {
        return a;
      } else if (((a).dtor_occurrences).contains((o).dtor_key)) {
        let _0_rec = _module.__default.Merge(((a).dtor_occurrences).get((o).dtor_key), o);
        let _1_df = ((((o).dtor_isFinal) && (_dafny.areEqual((a).dtor_declaredFinal, _module.OptNat.create_NoNat()))) ? (_module.OptNat.create_SomeNat((o).dtor_key)) : ((a).dtor_declaredFinal));
        return _module.Acc.create_Acc(((a).dtor_occurrences).update((o).dtor_key, _0_rec), (a).dtor_order, (a).dtor_overflow, (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, _1_df, (a).dtor_compactionIds, (a).dtor_unidentifiedCompactions, (a).dtor_compactionOverflow, (a).dtor_compactionObserved, (a).dtor_frozen);
      } else if ((_module.__default.KEY__BOUND).isLessThanOrEqualTo(new BigNumber(((a).dtor_occurrences).length))) {
        return _module.Acc.create_Acc((a).dtor_occurrences, (a).dtor_order, ((a).dtor_overflow).plus(_dafny.ONE), (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, (a).dtor_declaredFinal, (a).dtor_compactionIds, (a).dtor_unidentifiedCompactions, (a).dtor_compactionOverflow, (a).dtor_compactionObserved, (a).dtor_frozen);
      } else {
        let _2_rec = _module.__default.Merge(_module.__default.FreshRecord(o), o);
        let _3_df = (((o).dtor_isFinal) ? (_module.OptNat.create_SomeNat((o).dtor_key)) : ((a).dtor_declaredFinal));
        return _module.Acc.create_Acc(((a).dtor_occurrences).update((o).dtor_key, _2_rec), _dafny.Seq.Concat((a).dtor_order, _dafny.Seq.of((o).dtor_key)), (a).dtor_overflow, (a).dtor_lostPriorEvidence, _module.OptNat.create_SomeNat((o).dtor_key), _3_df, (a).dtor_compactionIds, (a).dtor_unidentifiedCompactions, (a).dtor_compactionOverflow, (a).dtor_compactionObserved, (a).dtor_frozen);
      }
    };
    static Fold(a, log) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((log).length)).isEqualTo(_dafny.ZERO)) {
          return a;
        } else {
          let _in0 = _module.__default.Admit(a, (log)[_dafny.ZERO]);
          let _in1 = (log).slice(_dafny.ONE);
          a = _in0;
          log = _in1;
          continue TAIL_CALL_START;
        }
      }
    };
    static RecordCompaction(a, compactionId) {
      if ((a).dtor_frozen) {
        return a;
      } else if ((compactionId).isEqualTo(_dafny.ZERO)) {
        return _module.Acc.create_Acc((a).dtor_occurrences, (a).dtor_order, (a).dtor_overflow, (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, (a).dtor_declaredFinal, (a).dtor_compactionIds, ((a).dtor_unidentifiedCompactions).plus(_dafny.ONE), (a).dtor_compactionOverflow, true, (a).dtor_frozen);
      } else if (((a).dtor_compactionIds).contains(compactionId)) {
        return _module.Acc.create_Acc((a).dtor_occurrences, (a).dtor_order, (a).dtor_overflow, (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, (a).dtor_declaredFinal, (a).dtor_compactionIds, (a).dtor_unidentifiedCompactions, (a).dtor_compactionOverflow, true, (a).dtor_frozen);
      } else if ((_module.__default.KEY__BOUND).isLessThanOrEqualTo(new BigNumber(((a).dtor_compactionIds).length))) {
        return _module.Acc.create_Acc((a).dtor_occurrences, (a).dtor_order, (a).dtor_overflow, (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, (a).dtor_declaredFinal, (a).dtor_compactionIds, (a).dtor_unidentifiedCompactions, ((a).dtor_compactionOverflow).plus(_dafny.ONE), true, (a).dtor_frozen);
      } else {
        return _module.Acc.create_Acc((a).dtor_occurrences, (a).dtor_order, (a).dtor_overflow, (a).dtor_lostPriorEvidence, (a).dtor_lastAdmitted, (a).dtor_declaredFinal, ((a).dtor_compactionIds).Union(_dafny.Set.fromElements(compactionId)), (a).dtor_unidentifiedCompactions, (a).dtor_compactionOverflow, true, (a).dtor_frozen);
      }
    };
    static Intake(l, o) {
      let _source0 = l;
      {
        if (_source0.is_Live) {
          let _0_a = (_source0).acc;
          return _module.Lifecycle.create_Live(_module.__default.Admit(_0_a, o));
        }
      }
      {
        let _1_a = (_source0).acc;
        return _module.Lifecycle.create_Retired(_1_a);
      }
    };
    static IntakeCompaction(l, id) {
      let _source0 = l;
      {
        if (_source0.is_Live) {
          let _0_a = (_source0).acc;
          return _module.Lifecycle.create_Live(_module.__default.RecordCompaction(_0_a, id));
        }
      }
      {
        let _1_a = (_source0).acc;
        return _module.Lifecycle.create_Retired(_1_a);
      }
    };
    static EmptyScan() {
      return _module.Scan.create_Scan(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO, false, _dafny.ZERO, _dafny.ZERO, _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat(), _module.OptNat.create_NoNat());
    };
    static ScanStep(s, k, rec) {
      let _pat_let_tv0 = s;
      let _pat_let_tv1 = rec;
      let _pat_let_tv2 = s;
      let _pat_let_tv3 = rec;
      let _pat_let_tv4 = s;
      let _pat_let_tv5 = s;
      let _pat_let_tv6 = s;
      let _pat_let_tv7 = rec;
      let _pat_let_tv8 = rec;
      let _pat_let_tv9 = rec;
      let _pat_let_tv10 = rec;
      let _pat_let_tv11 = rec;
      let _0_kn = ((!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) ? (_dafny.ONE) : (_dafny.ZERO));
      let _1_dn = (((_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && ((rec).dtor_occupancyDenied)) ? (_dafny.ONE) : (_dafny.ZERO));
      let _2_an = (((_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && (!((rec).dtor_occupancyDenied))) ? (_dafny.ONE) : (_dafny.ZERO));
      let _3_s1 = function (_pat_let6_0) {
        return function (_4_dt__update__tmp_h0) {
          return function (_pat_let7_0) {
            return function (_5_dt__update_hunidentified_h0) {
              return function (_pat_let8_0) {
                return function (_6_dt__update_hcontested_h0) {
                  return function (_pat_let9_0) {
                    return function (_7_dt__update_habsent_h0) {
                      return function (_pat_let10_0) {
                        return function (_8_dt__update_hdenied_h0) {
                          return function (_pat_let11_0) {
                            return function (_9_dt__update_hknown_h0) {
                              return _module.Scan.create_Scan(_9_dt__update_hknown_h0, _8_dt__update_hdenied_h0, _7_dt__update_habsent_h0, _6_dt__update_hcontested_h0, (_4_dt__update__tmp_h0).dtor_knownCapacity, _5_dt__update_hunidentified_h0, (_4_dt__update__tmp_h0).dtor_lastKnown, (_4_dt__update__tmp_h0).dtor_lastKnownModel, (_4_dt__update__tmp_h0).dtor_lastKnownCap, (_4_dt__update__tmp_h0).dtor_peak, (_4_dt__update__tmp_h0).dtor_peakKey, (_4_dt__update__tmp_h0).dtor_peakModel, (_4_dt__update__tmp_h0).dtor_peakCap, (_4_dt__update__tmp_h0).dtor_lastCapValue, (_4_dt__update__tmp_h0).dtor_lastCapModel);
                            }(_pat_let11_0);
                          }(((_pat_let_tv6).dtor_known).plus(_0_kn));
                        }(_pat_let10_0);
                      }(((_pat_let_tv5).dtor_denied).plus(_1_dn));
                    }(_pat_let9_0);
                  }(((_pat_let_tv4).dtor_absent).plus(_2_an));
                }(_pat_let8_0);
              }(((_pat_let_tv2).dtor_contested) || ((_pat_let_tv3).dtor_contested));
            }(_pat_let7_0);
          }(((_pat_let_tv0).dtor_unidentified).plus((((_pat_let_tv1).dtor_identified) ? (_dafny.ZERO) : (_dafny.ONE))));
        }(_pat_let6_0);
      }(s);
      let _10_s2 = ((!_dafny.areEqual((rec).dtor_capacity, _module.OptNat.create_NoNat())) ? (function (_pat_let12_0) {
        return function (_11_dt__update__tmp_h1) {
          return function (_pat_let13_0) {
            return function (_12_dt__update_hlastCapModel_h0) {
              return function (_pat_let14_0) {
                return function (_13_dt__update_hlastCapValue_h0) {
                  return function (_pat_let15_0) {
                    return function (_14_dt__update_hknownCapacity_h0) {
                      return _module.Scan.create_Scan((_11_dt__update__tmp_h1).dtor_known, (_11_dt__update__tmp_h1).dtor_denied, (_11_dt__update__tmp_h1).dtor_absent, (_11_dt__update__tmp_h1).dtor_contested, _14_dt__update_hknownCapacity_h0, (_11_dt__update__tmp_h1).dtor_unidentified, (_11_dt__update__tmp_h1).dtor_lastKnown, (_11_dt__update__tmp_h1).dtor_lastKnownModel, (_11_dt__update__tmp_h1).dtor_lastKnownCap, (_11_dt__update__tmp_h1).dtor_peak, (_11_dt__update__tmp_h1).dtor_peakKey, (_11_dt__update__tmp_h1).dtor_peakModel, (_11_dt__update__tmp_h1).dtor_peakCap, _13_dt__update_hlastCapValue_h0, _12_dt__update_hlastCapModel_h0);
                    }(_pat_let15_0);
                  }(((_3_s1).dtor_knownCapacity).plus(_dafny.ONE));
                }(_pat_let14_0);
              }((_pat_let_tv8).dtor_capacity);
            }(_pat_let13_0);
          }((_pat_let_tv7).dtor_modelId);
        }(_pat_let12_0);
      }(_3_s1)) : (_3_s1));
      let _15_s3 = ((!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) ? (function (_pat_let16_0) {
        return function (_16_dt__update__tmp_h2) {
          return function (_pat_let17_0) {
            return function (_17_dt__update_hlastKnownCap_h0) {
              return function (_pat_let18_0) {
                return function (_18_dt__update_hlastKnownModel_h0) {
                  return function (_pat_let19_0) {
                    return function (_19_dt__update_hlastKnown_h0) {
                      return _module.Scan.create_Scan((_16_dt__update__tmp_h2).dtor_known, (_16_dt__update__tmp_h2).dtor_denied, (_16_dt__update__tmp_h2).dtor_absent, (_16_dt__update__tmp_h2).dtor_contested, (_16_dt__update__tmp_h2).dtor_knownCapacity, (_16_dt__update__tmp_h2).dtor_unidentified, _19_dt__update_hlastKnown_h0, _18_dt__update_hlastKnownModel_h0, _17_dt__update_hlastKnownCap_h0, (_16_dt__update__tmp_h2).dtor_peak, (_16_dt__update__tmp_h2).dtor_peakKey, (_16_dt__update__tmp_h2).dtor_peakModel, (_16_dt__update__tmp_h2).dtor_peakCap, (_16_dt__update__tmp_h2).dtor_lastCapValue, (_16_dt__update__tmp_h2).dtor_lastCapModel);
                    }(_pat_let19_0);
                  }((_pat_let_tv11).dtor_occupancy);
                }(_pat_let18_0);
              }((_pat_let_tv10).dtor_modelId);
            }(_pat_let17_0);
          }((_pat_let_tv9).dtor_capacity);
        }(_pat_let16_0);
      }(_10_s2)) : (_10_s2));
      if ((!_dafny.areEqual((rec).dtor_occupancy, _module.OptNat.create_NoNat())) && ((_dafny.areEqual((_15_s3).dtor_peak, _module.OptNat.create_NoNat())) || ((_module.__default.Val((_15_s3).dtor_peak)).isLessThan(_module.__default.Val((rec).dtor_occupancy))))) {
        let _20_dt__update__tmp_h3 = _15_s3;
        let _21_dt__update_hpeakCap_h0 = (rec).dtor_capacity;
        let _22_dt__update_hpeakModel_h0 = (rec).dtor_modelId;
        let _23_dt__update_hpeakKey_h0 = _module.OptNat.create_SomeNat(k);
        let _24_dt__update_hpeak_h0 = (rec).dtor_occupancy;
        return _module.Scan.create_Scan((_20_dt__update__tmp_h3).dtor_known, (_20_dt__update__tmp_h3).dtor_denied, (_20_dt__update__tmp_h3).dtor_absent, (_20_dt__update__tmp_h3).dtor_contested, (_20_dt__update__tmp_h3).dtor_knownCapacity, (_20_dt__update__tmp_h3).dtor_unidentified, (_20_dt__update__tmp_h3).dtor_lastKnown, (_20_dt__update__tmp_h3).dtor_lastKnownModel, (_20_dt__update__tmp_h3).dtor_lastKnownCap, _24_dt__update_hpeak_h0, _23_dt__update_hpeakKey_h0, _22_dt__update_hpeakModel_h0, _21_dt__update_hpeakCap_h0, (_20_dt__update__tmp_h3).dtor_lastCapValue, (_20_dt__update__tmp_h3).dtor_lastCapModel);
      } else {
        return _15_s3;
      }
    };
    static ScanAcc(order, m, i, s) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((order).length)).isLessThanOrEqualTo(i)) {
          return s;
        } else if ((m).contains((order)[i])) {
          let _in0 = order;
          let _in1 = m;
          let _in2 = (i).plus(_dafny.ONE);
          let _in3 = _module.__default.ScanStep(s, (order)[i], (m).get((order)[i]));
          order = _in0;
          m = _in1;
          i = _in2;
          s = _in3;
          continue TAIL_CALL_START;
        } else {
          let _in4 = order;
          let _in5 = m;
          let _in6 = (i).plus(_dafny.ONE);
          let _in7 = s;
          order = _in4;
          m = _in5;
          i = _in6;
          s = _in7;
          continue TAIL_CALL_START;
        }
      }
    };
    static ScanOrder(order, m) {
      return _module.__default.ScanAcc(order, m, _dafny.ZERO, _module.__default.EmptyScan());
    };
    static MaxOpt(a, b) {
      if (_dafny.areEqual(a, _module.OptNat.create_NoNat())) {
        return b;
      } else if (_dafny.areEqual(b, _module.OptNat.create_NoNat())) {
        return a;
      } else if ((_module.__default.Val(b)).isLessThanOrEqualTo(_module.__default.Val(a))) {
        return a;
      } else {
        return b;
      }
    };
    static ReportedFold(order, m, i, acc) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((order).length)).isLessThanOrEqualTo(i)) {
          return acc;
        } else if ((m).contains((order)[i])) {
          let _in0 = order;
          let _in1 = m;
          let _in2 = (i).plus(_dafny.ONE);
          let _in3 = _module.__default.MaxOpt(acc, ((m).get((order)[i])).dtor_reportedInput);
          order = _in0;
          m = _in1;
          i = _in2;
          acc = _in3;
          continue TAIL_CALL_START;
        } else {
          let _in4 = order;
          let _in5 = m;
          let _in6 = (i).plus(_dafny.ONE);
          let _in7 = acc;
          order = _in4;
          m = _in5;
          i = _in6;
          acc = _in7;
          continue TAIL_CALL_START;
        }
      }
    };
    static CompositionFold(order, m, i, acc) {
      TAIL_CALL_START: while (true) {
        if ((new BigNumber((order).length)).isLessThanOrEqualTo(i)) {
          return acc;
        } else if ((m).contains((order)[i])) {
          let _in0 = order;
          let _in1 = m;
          let _in2 = (i).plus(_dafny.ONE);
          let _in3 = _module.__default.MaxOpt(acc, ((m).get((order)[i])).dtor_composition);
          order = _in0;
          m = _in1;
          i = _in2;
          acc = _in3;
          continue TAIL_CALL_START;
        } else {
          let _in4 = order;
          let _in5 = m;
          let _in6 = (i).plus(_dafny.ONE);
          let _in7 = acc;
          order = _in4;
          m = _in5;
          i = _in6;
          acc = _in7;
          continue TAIL_CALL_START;
        }
      }
    };
    static FinalKey(a) {
      if (!_dafny.areEqual((a).dtor_declaredFinal, _module.OptNat.create_NoNat())) {
        return (a).dtor_declaredFinal;
      } else {
        return (a).dtor_lastAdmitted;
      }
    };
    static FinalOccupancy(a) {
      let _0_fk = _module.__default.FinalKey(a);
      if ((!_dafny.areEqual(_0_fk, _module.OptNat.create_NoNat())) && (((a).dtor_occurrences).contains(_module.__default.Val(_0_fk)))) {
        return (((a).dtor_occurrences).get(_module.__default.Val(_0_fk))).dtor_occupancy;
      } else {
        return _module.OptNat.create_NoNat();
      }
    };
    static FinalCapacity(a) {
      let _0_fk = _module.__default.FinalKey(a);
      if ((!_dafny.areEqual(_0_fk, _module.OptNat.create_NoNat())) && (((a).dtor_occurrences).contains(_module.__default.Val(_0_fk)))) {
        return (((a).dtor_occurrences).get(_module.__default.Val(_0_fk))).dtor_capacity;
      } else {
        return _module.OptNat.create_NoNat();
      }
    };
    static ObservedAnything(a) {
      return ((_dafny.ZERO).isLessThan(new BigNumber(((a).dtor_occurrences).length))) || ((a).dtor_compactionObserved);
    };
    static AnyContested(m) {
      return _dafny.Quantifier((m).Keys.Elements, false, function (_exists_var_0) {
        let _0_k = _exists_var_0;
        return ((m).contains(_0_k)) && (((m).get(_0_k)).dtor_contested);
      });
    };
    static LostEvidence(a, s) {
      return (((_dafny.ZERO).isLessThan((a).dtor_overflow)) || ((a).dtor_lostPriorEvidence)) || (_module.__default.AnyContested((a).dtor_occurrences));
    };
    static KnownCount(m) {
      return new BigNumber((function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (m).Keys.Elements) {
          let _0_k = _compr_0;
          if (((m).contains(_0_k)) && (!_dafny.areEqual(((m).get(_0_k)).dtor_occupancy, _module.OptNat.create_NoNat()))) {
            _coll0.add(_0_k);
          }
        }
        return _coll0;
      }()).length);
    };
    static DeniedCount(m) {
      return new BigNumber((function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (m).Keys.Elements) {
          let _0_k = _compr_0;
          if ((((m).contains(_0_k)) && (_dafny.areEqual(((m).get(_0_k)).dtor_occupancy, _module.OptNat.create_NoNat()))) && (((m).get(_0_k)).dtor_occupancyDenied)) {
            _coll0.add(_0_k);
          }
        }
        return _coll0;
      }()).length);
    };
    static AbsentCount(m) {
      return new BigNumber((function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (m).Keys.Elements) {
          let _0_k = _compr_0;
          if ((((m).contains(_0_k)) && (_dafny.areEqual(((m).get(_0_k)).dtor_occupancy, _module.OptNat.create_NoNat()))) && (!(((m).get(_0_k)).dtor_occupancyDenied))) {
            _coll0.add(_0_k);
          }
        }
        return _coll0;
      }()).length);
    };
    static KnownCapCount(m) {
      return new BigNumber((function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (m).Keys.Elements) {
          let _0_k = _compr_0;
          if (((m).contains(_0_k)) && (!_dafny.areEqual(((m).get(_0_k)).dtor_capacity, _module.OptNat.create_NoNat()))) {
            _coll0.add(_0_k);
          }
        }
        return _coll0;
      }()).length);
    };
    static UnidentifiedCount(m) {
      return new BigNumber((function () {
        let _coll0 = new _dafny.Set();
        for (const _compr_0 of (m).Keys.Elements) {
          let _0_k = _compr_0;
          if (((m).contains(_0_k)) && (!(((m).get(_0_k)).dtor_identified))) {
            _coll0.add(_0_k);
          }
        }
        return _coll0;
      }()).length);
    };
    static OccCoverage(total, known, absent, lost) {
      if ((known).isEqualTo(_dafny.ZERO)) {
        return _module.Coverage.create_CovUnavailable();
      } else if ((((known).isEqualTo(total)) && ((absent).isEqualTo(_dafny.ZERO))) && (!(lost))) {
        return _module.Coverage.create_CovAvailable();
      } else {
        return _module.Coverage.create_CovPartial();
      }
    };
    static CapCoverage(total, knownCap, lost) {
      if ((knownCap).isEqualTo(_dafny.ZERO)) {
        return _module.Coverage.create_CovUnavailable();
      } else if (((knownCap).isEqualTo(total)) && (!(lost))) {
        return _module.Coverage.create_CovAvailable();
      } else {
        return _module.Coverage.create_CovPartial();
      }
    };
    static LogicalCoverage(total, unidentified, lost) {
      if (((total).isEqualTo(_dafny.ZERO)) || ((_dafny.ZERO).isLessThan(unidentified))) {
        return _module.Coverage.create_CovUnavailable();
      } else if (lost) {
        return _module.Coverage.create_CovPartial();
      } else {
        return _module.Coverage.create_CovAvailable();
      }
    };
    static CompactionCoverage(a) {
      if (!((a).dtor_compactionObserved)) {
        return _module.Coverage.create_CovUnavailable();
      } else if (((_dafny.ZERO).isLessThan((a).dtor_unidentifiedCompactions)) || ((_dafny.ZERO).isLessThan((a).dtor_compactionOverflow))) {
        return _module.Coverage.create_CovUnavailable();
      } else {
        return _module.Coverage.create_CovAvailable();
      }
    };
    static Project(a) {
      let _0_s = _module.__default.ScanOrder((a).dtor_order, (a).dtor_occurrences);
      let _1_total = new BigNumber(((a).dtor_occurrences).length);
      let _2_lost = _module.__default.LostEvidence(a, _0_s);
      let _3_known = _module.__default.KnownCount((a).dtor_occurrences);
      let _4_absent = _module.__default.AbsentCount((a).dtor_occurrences);
      let _5_knownCap = _module.__default.KnownCapCount((a).dtor_occurrences);
      let _6_unidentified = _module.__default.UnidentifiedCount((a).dtor_occurrences);
      let _7_occCov = _module.__default.OccCoverage(_1_total, _3_known, _4_absent, _2_lost);
      let _8_capCov = _module.__default.CapCoverage(_1_total, _5_knownCap, _2_lost);
      let _9_lrCov = _module.__default.LogicalCoverage(_1_total, _6_unidentified, _2_lost);
      let _10_compCov = _module.__default.CompactionCoverage(a);
      let _11_finOcc = _module.__default.FinalOccupancy(a);
      let _12_finCap = _module.__default.FinalCapacity(a);
      let _13_reported = _module.__default.ReportedFold((a).dtor_order, (a).dtor_occurrences, _dafny.ZERO, _module.OptNat.create_NoNat());
      let _14_composition = _module.__default.CompositionFold((a).dtor_order, (a).dtor_occurrences, _dafny.ZERO, _module.OptNat.create_NoNat());
      let _15_compPresent = !_dafny.areEqual(_14_composition, _module.OptNat.create_NoNat());
      let _16_complete = (((((((_module.__default.ObservedAnything(a)) && ((_dafny.ZERO).isLessThan(_3_known))) && (!_dafny.areEqual(_13_reported, _module.OptNat.create_NoNat()))) && (_dafny.areEqual(_7_occCov, _module.Coverage.create_CovAvailable()))) && (_dafny.areEqual(_8_capCov, _module.Coverage.create_CovAvailable()))) && (!_dafny.areEqual(_11_finOcc, _module.OptNat.create_NoNat()))) && (!_dafny.areEqual(_12_finCap, _module.OptNat.create_NoNat()))) && (!(_2_lost));
      let _17_coverage = ((!(_module.__default.ObservedAnything(a))) ? (_module.Completeness.create_CvgUnavailable()) : (((_16_complete) ? (_module.Completeness.create_CvgComplete()) : (_module.Completeness.create_CvgPartial()))));
      return _module.Projection.create_Projection(_17_coverage, (a).dtor_overflow, _1_total, _9_lrCov, !_dafny.areEqual(_13_reported, _module.OptNat.create_NoNat()), _module.__default.Val(_13_reported), _dafny.ZERO, _dafny.ZERO, _7_occCov, _11_finOcc, (_0_s).dtor_lastKnown, (_0_s).dtor_peak, (_0_s).dtor_peakKey, _3_known, (_module.__default.DeniedCount((a).dtor_occurrences)).plus(_4_absent), _8_capCov, (_0_s).dtor_lastCapValue, _15_compPresent, _module.__default.Val(_14_composition), _10_compCov, ((_dafny.areEqual(_10_compCov, _module.Coverage.create_CovAvailable())) ? (_module.OptNat.create_SomeNat(new BigNumber(((a).dtor_compactionIds).length))) : (_module.OptNat.create_NoNat())));
    };
    static Cut(l) {
      let _source0 = l;
      {
        if (_source0.is_Live) {
          let _0_a = (_source0).acc;
          let _1_frozen = function (_pat_let20_0) {
            return function (_2_dt__update__tmp_h0) {
              return function (_pat_let21_0) {
                return function (_3_dt__update_hfrozen_h0) {
                  return _module.Acc.create_Acc((_2_dt__update__tmp_h0).dtor_occurrences, (_2_dt__update__tmp_h0).dtor_order, (_2_dt__update__tmp_h0).dtor_overflow, (_2_dt__update__tmp_h0).dtor_lostPriorEvidence, (_2_dt__update__tmp_h0).dtor_lastAdmitted, (_2_dt__update__tmp_h0).dtor_declaredFinal, (_2_dt__update__tmp_h0).dtor_compactionIds, (_2_dt__update__tmp_h0).dtor_unidentifiedCompactions, (_2_dt__update__tmp_h0).dtor_compactionOverflow, (_2_dt__update__tmp_h0).dtor_compactionObserved, _3_dt__update_hfrozen_h0);
                }(_pat_let21_0);
              }(true);
            }(_pat_let20_0);
          }(_0_a);
          return _module.CutOut.create_CutOut(_module.Lifecycle.create_Retired(_1_frozen), _module.__default.Project(_1_frozen));
        }
      }
      {
        let _4_a = (_source0).acc;
        let _5_frozen = function (_pat_let22_0) {
          return function (_6_dt__update__tmp_h1) {
            return function (_pat_let23_0) {
              return function (_7_dt__update_hfrozen_h1) {
                return _module.Acc.create_Acc((_6_dt__update__tmp_h1).dtor_occurrences, (_6_dt__update__tmp_h1).dtor_order, (_6_dt__update__tmp_h1).dtor_overflow, (_6_dt__update__tmp_h1).dtor_lostPriorEvidence, (_6_dt__update__tmp_h1).dtor_lastAdmitted, (_6_dt__update__tmp_h1).dtor_declaredFinal, (_6_dt__update__tmp_h1).dtor_compactionIds, (_6_dt__update__tmp_h1).dtor_unidentifiedCompactions, (_6_dt__update__tmp_h1).dtor_compactionOverflow, (_6_dt__update__tmp_h1).dtor_compactionObserved, _7_dt__update_hfrozen_h1);
              }(_pat_let23_0);
            }(true);
          }(_pat_let22_0);
        }(_4_a);
        return _module.CutOut.create_CutOut(_module.Lifecycle.create_Retired(_5_frozen), _module.__default.Project(_5_frozen));
      }
    };
    static Peek(l) {
      let _source0 = l;
      {
        if (_source0.is_Live) {
          let _0_a = (_source0).acc;
          return _module.__default.Project(_0_a);
        }
      }
      {
        let _1_a = (_source0).acc;
        return _module.__default.Project(_1_a);
      }
    };
    static OccupancyPercentage(value, capacity) {
      if ((capacity).isEqualTo(_dafny.ZERO)) {
        return _dafny.ZERO;
      } else {
        return ((_dafny.EuclideanDivision(value, capacity)).multipliedBy(new BigNumber(100))).plus(_dafny.EuclideanDivision(((value).mod(capacity)).multipliedBy(new BigNumber(100)), capacity));
      }
    };
    static BarFill(percentage) {
      let _0_c = (((new BigNumber(100)).isLessThan(percentage)) ? (new BigNumber(100)) : (percentage));
      let _1_f = _dafny.EuclideanDivision(((_0_c).multipliedBy(new BigNumber(20))).plus(new BigNumber(50)), new BigNumber(100));
      if ((new BigNumber(20)).isLessThan(_1_f)) {
        return new BigNumber(20);
      } else {
        return _1_f;
      }
    };
    static OverWindow(value, capacity) {
      return ((_dafny.ZERO).isLessThan(capacity)) && ((capacity).isLessThan(value));
    };
    static ScopeKey(session, incarnation) {
      return ((session).multipliedBy(new BigNumber(1000000))).plus(incarnation);
    };
    static ScopeIntake(reg, s, o) {
      let _0_l = (((reg).contains(s)) ? ((reg).get(s)) : (_module.Lifecycle.create_Live(_module.__default.EmptyAcc())));
      return (reg).update(s, _module.__default.Intake(_0_l, o));
    };
    static ScopeCut(reg, s) {
      let _0_l = (((reg).contains(s)) ? ((reg).get(s)) : (_module.Lifecycle.create_Live(_module.__default.EmptyAcc())));
      return (reg).update(s, (_module.__default.Cut(_0_l)).dtor_life);
    };
    static RoundingAgreement(value, capacity) {
      return ((capacity).isEqualTo(_dafny.ZERO)) || ((_module.__default.OccupancyPercentage(value, capacity)).isEqualTo(_dafny.EuclideanDivision((value).multipliedBy(new BigNumber(100)), capacity)));
    };
    static get KEY__BOUND() {
      return new BigNumber(4096);
    };
    static get AUTH__SINGLE() {
      return _dafny.ONE;
    };
    static get AUTH__UNKNOWN() {
      return new BigNumber(3);
    };
    static get AUTH__ABSENT() {
      return _dafny.ZERO;
    };
    static get AUTH__KNOWN() {
      return new BigNumber(2);
    };
  };

  $module.OptNat = class OptNat {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoNat() {
      let $dt = new OptNat(0);
      return $dt;
    }
    static create_SomeNat(v) {
      let $dt = new OptNat(1);
      $dt.v = v;
      return $dt;
    }
    get is_NoNat() { return this.$tag === 0; }
    get is_SomeNat() { return this.$tag === 1; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "OptNat.NoNat";
      } else if (this.$tag === 1) {
        return "OptNat.SomeNat" + "(" + _dafny.toString(this.v) + ")";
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
      return _module.OptNat.create_NoNat();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptNat.Default();
        }
      };
    }
  }

  $module.Reading = class Reading {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_ReadingAbsent() {
      let $dt = new Reading(0);
      return $dt;
    }
    static create_ReadingDenied() {
      let $dt = new Reading(1);
      return $dt;
    }
    static create_ReadingKnown(value) {
      let $dt = new Reading(2);
      $dt.value = value;
      return $dt;
    }
    get is_ReadingAbsent() { return this.$tag === 0; }
    get is_ReadingDenied() { return this.$tag === 1; }
    get is_ReadingKnown() { return this.$tag === 2; }
    get dtor_value() { return this.value; }
    toString() {
      if (this.$tag === 0) {
        return "Reading.ReadingAbsent";
      } else if (this.$tag === 1) {
        return "Reading.ReadingDenied";
      } else if (this.$tag === 2) {
        return "Reading.ReadingKnown" + "(" + _dafny.toString(this.value) + ")";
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
        return other.$tag === 2 && _dafny.areEqual(this.value, other.value);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Reading.create_ReadingAbsent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Reading.Default();
        }
      };
    }
  }

  $module.Observation = class Observation {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Observation(key, reportedInput, cacheRead, cacheWrite, composition, authState, authAttempts, authValue, capacity, modelId, identified, isFinal) {
      let $dt = new Observation(0);
      $dt.key = key;
      $dt.reportedInput = reportedInput;
      $dt.cacheRead = cacheRead;
      $dt.cacheWrite = cacheWrite;
      $dt.composition = composition;
      $dt.authState = authState;
      $dt.authAttempts = authAttempts;
      $dt.authValue = authValue;
      $dt.capacity = capacity;
      $dt.modelId = modelId;
      $dt.identified = identified;
      $dt.isFinal = isFinal;
      return $dt;
    }
    get is_Observation() { return this.$tag === 0; }
    get dtor_key() { return this.key; }
    get dtor_reportedInput() { return this.reportedInput; }
    get dtor_cacheRead() { return this.cacheRead; }
    get dtor_cacheWrite() { return this.cacheWrite; }
    get dtor_composition() { return this.composition; }
    get dtor_authState() { return this.authState; }
    get dtor_authAttempts() { return this.authAttempts; }
    get dtor_authValue() { return this.authValue; }
    get dtor_capacity() { return this.capacity; }
    get dtor_modelId() { return this.modelId; }
    get dtor_identified() { return this.identified; }
    get dtor_isFinal() { return this.isFinal; }
    toString() {
      if (this.$tag === 0) {
        return "Observation.Observation" + "(" + _dafny.toString(this.key) + ", " + _dafny.toString(this.reportedInput) + ", " + _dafny.toString(this.cacheRead) + ", " + _dafny.toString(this.cacheWrite) + ", " + _dafny.toString(this.composition) + ", " + _dafny.toString(this.authState) + ", " + _dafny.toString(this.authAttempts) + ", " + _dafny.toString(this.authValue) + ", " + _dafny.toString(this.capacity) + ", " + _dafny.toString(this.modelId) + ", " + _dafny.toString(this.identified) + ", " + _dafny.toString(this.isFinal) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.key, other.key) && _dafny.areEqual(this.reportedInput, other.reportedInput) && _dafny.areEqual(this.cacheRead, other.cacheRead) && _dafny.areEqual(this.cacheWrite, other.cacheWrite) && _dafny.areEqual(this.composition, other.composition) && _dafny.areEqual(this.authState, other.authState) && _dafny.areEqual(this.authAttempts, other.authAttempts) && _dafny.areEqual(this.authValue, other.authValue) && _dafny.areEqual(this.capacity, other.capacity) && _dafny.areEqual(this.modelId, other.modelId) && this.identified === other.identified && this.isFinal === other.isFinal;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Observation.create_Observation(_dafny.ZERO, _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _dafny.ZERO, _dafny.ZERO, _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Observation.Default();
        }
      };
    }
  }

  $module.Record = class Record {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Record(reportedInput, cacheRead, cacheWrite, composition, occupancy, occupancyDenied, capacity, modelId, contested, identified) {
      let $dt = new Record(0);
      $dt.reportedInput = reportedInput;
      $dt.cacheRead = cacheRead;
      $dt.cacheWrite = cacheWrite;
      $dt.composition = composition;
      $dt.occupancy = occupancy;
      $dt.occupancyDenied = occupancyDenied;
      $dt.capacity = capacity;
      $dt.modelId = modelId;
      $dt.contested = contested;
      $dt.identified = identified;
      return $dt;
    }
    get is_Record() { return this.$tag === 0; }
    get dtor_reportedInput() { return this.reportedInput; }
    get dtor_cacheRead() { return this.cacheRead; }
    get dtor_cacheWrite() { return this.cacheWrite; }
    get dtor_composition() { return this.composition; }
    get dtor_occupancy() { return this.occupancy; }
    get dtor_occupancyDenied() { return this.occupancyDenied; }
    get dtor_capacity() { return this.capacity; }
    get dtor_modelId() { return this.modelId; }
    get dtor_contested() { return this.contested; }
    get dtor_identified() { return this.identified; }
    toString() {
      if (this.$tag === 0) {
        return "Record.Record" + "(" + _dafny.toString(this.reportedInput) + ", " + _dafny.toString(this.cacheRead) + ", " + _dafny.toString(this.cacheWrite) + ", " + _dafny.toString(this.composition) + ", " + _dafny.toString(this.occupancy) + ", " + _dafny.toString(this.occupancyDenied) + ", " + _dafny.toString(this.capacity) + ", " + _dafny.toString(this.modelId) + ", " + _dafny.toString(this.contested) + ", " + _dafny.toString(this.identified) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.reportedInput, other.reportedInput) && _dafny.areEqual(this.cacheRead, other.cacheRead) && _dafny.areEqual(this.cacheWrite, other.cacheWrite) && _dafny.areEqual(this.composition, other.composition) && _dafny.areEqual(this.occupancy, other.occupancy) && this.occupancyDenied === other.occupancyDenied && _dafny.areEqual(this.capacity, other.capacity) && _dafny.areEqual(this.modelId, other.modelId) && this.contested === other.contested && this.identified === other.identified;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Record.create_Record(_module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), false, _module.OptNat.Default(), _module.OptNat.Default(), false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Record.Default();
        }
      };
    }
  }

  $module.Acc = class Acc {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Acc(occurrences, order, overflow, lostPriorEvidence, lastAdmitted, declaredFinal, compactionIds, unidentifiedCompactions, compactionOverflow, compactionObserved, frozen) {
      let $dt = new Acc(0);
      $dt.occurrences = occurrences;
      $dt.order = order;
      $dt.overflow = overflow;
      $dt.lostPriorEvidence = lostPriorEvidence;
      $dt.lastAdmitted = lastAdmitted;
      $dt.declaredFinal = declaredFinal;
      $dt.compactionIds = compactionIds;
      $dt.unidentifiedCompactions = unidentifiedCompactions;
      $dt.compactionOverflow = compactionOverflow;
      $dt.compactionObserved = compactionObserved;
      $dt.frozen = frozen;
      return $dt;
    }
    get is_Acc() { return this.$tag === 0; }
    get dtor_occurrences() { return this.occurrences; }
    get dtor_order() { return this.order; }
    get dtor_overflow() { return this.overflow; }
    get dtor_lostPriorEvidence() { return this.lostPriorEvidence; }
    get dtor_lastAdmitted() { return this.lastAdmitted; }
    get dtor_declaredFinal() { return this.declaredFinal; }
    get dtor_compactionIds() { return this.compactionIds; }
    get dtor_unidentifiedCompactions() { return this.unidentifiedCompactions; }
    get dtor_compactionOverflow() { return this.compactionOverflow; }
    get dtor_compactionObserved() { return this.compactionObserved; }
    get dtor_frozen() { return this.frozen; }
    toString() {
      if (this.$tag === 0) {
        return "Acc.Acc" + "(" + _dafny.toString(this.occurrences) + ", " + _dafny.toString(this.order) + ", " + _dafny.toString(this.overflow) + ", " + _dafny.toString(this.lostPriorEvidence) + ", " + _dafny.toString(this.lastAdmitted) + ", " + _dafny.toString(this.declaredFinal) + ", " + _dafny.toString(this.compactionIds) + ", " + _dafny.toString(this.unidentifiedCompactions) + ", " + _dafny.toString(this.compactionOverflow) + ", " + _dafny.toString(this.compactionObserved) + ", " + _dafny.toString(this.frozen) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.occurrences, other.occurrences) && _dafny.areEqual(this.order, other.order) && _dafny.areEqual(this.overflow, other.overflow) && this.lostPriorEvidence === other.lostPriorEvidence && _dafny.areEqual(this.lastAdmitted, other.lastAdmitted) && _dafny.areEqual(this.declaredFinal, other.declaredFinal) && _dafny.areEqual(this.compactionIds, other.compactionIds) && _dafny.areEqual(this.unidentifiedCompactions, other.unidentifiedCompactions) && _dafny.areEqual(this.compactionOverflow, other.compactionOverflow) && this.compactionObserved === other.compactionObserved && this.frozen === other.frozen;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Acc.create_Acc(_dafny.Map.Empty, _dafny.Seq.of(), _dafny.ZERO, false, _module.OptNat.Default(), _module.OptNat.Default(), _dafny.Set.Empty, _dafny.ZERO, _dafny.ZERO, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Acc.Default();
        }
      };
    }
  }

  $module.Lifecycle = class Lifecycle {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Live(acc) {
      let $dt = new Lifecycle(0);
      $dt.acc = acc;
      return $dt;
    }
    static create_Retired(acc) {
      let $dt = new Lifecycle(1);
      $dt.acc = acc;
      return $dt;
    }
    get is_Live() { return this.$tag === 0; }
    get is_Retired() { return this.$tag === 1; }
    get dtor_acc() { return this.acc; }
    toString() {
      if (this.$tag === 0) {
        return "Lifecycle.Live" + "(" + _dafny.toString(this.acc) + ")";
      } else if (this.$tag === 1) {
        return "Lifecycle.Retired" + "(" + _dafny.toString(this.acc) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.acc, other.acc);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.acc, other.acc);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Lifecycle.create_Live(_module.Acc.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Lifecycle.Default();
        }
      };
    }
  }

  $module.Coverage = class Coverage {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CovAvailable() {
      let $dt = new Coverage(0);
      return $dt;
    }
    static create_CovPartial() {
      let $dt = new Coverage(1);
      return $dt;
    }
    static create_CovUnavailable() {
      let $dt = new Coverage(2);
      return $dt;
    }
    get is_CovAvailable() { return this.$tag === 0; }
    get is_CovPartial() { return this.$tag === 1; }
    get is_CovUnavailable() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Coverage.create_CovAvailable();
      yield Coverage.create_CovPartial();
      yield Coverage.create_CovUnavailable();
    }
    toString() {
      if (this.$tag === 0) {
        return "Coverage.CovAvailable";
      } else if (this.$tag === 1) {
        return "Coverage.CovPartial";
      } else if (this.$tag === 2) {
        return "Coverage.CovUnavailable";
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
      return _module.Coverage.create_CovAvailable();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Coverage.Default();
        }
      };
    }
  }

  $module.Completeness = class Completeness {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CvgComplete() {
      let $dt = new Completeness(0);
      return $dt;
    }
    static create_CvgPartial() {
      let $dt = new Completeness(1);
      return $dt;
    }
    static create_CvgUnavailable() {
      let $dt = new Completeness(2);
      return $dt;
    }
    get is_CvgComplete() { return this.$tag === 0; }
    get is_CvgPartial() { return this.$tag === 1; }
    get is_CvgUnavailable() { return this.$tag === 2; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Completeness.create_CvgComplete();
      yield Completeness.create_CvgPartial();
      yield Completeness.create_CvgUnavailable();
    }
    toString() {
      if (this.$tag === 0) {
        return "Completeness.CvgComplete";
      } else if (this.$tag === 1) {
        return "Completeness.CvgPartial";
      } else if (this.$tag === 2) {
        return "Completeness.CvgUnavailable";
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
      return _module.Completeness.create_CvgComplete();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Completeness.Default();
        }
      };
    }
  }

  $module.Projection = class Projection {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Projection(coverage, overflow, logicalRequests, logicalRequestsCoverage, reportedInputPresent, reportedInputTotal, cacheReadTotal, cacheWriteTotal, occupancyCoverage, finalValue, lastValue, peakValue, peakKey, knownOccupancy, unknownOccupancy, capacityCoverage, capacityValue, compositionPresent, compositionTokens, compactionCoverage, committedCount) {
      let $dt = new Projection(0);
      $dt.coverage = coverage;
      $dt.overflow = overflow;
      $dt.logicalRequests = logicalRequests;
      $dt.logicalRequestsCoverage = logicalRequestsCoverage;
      $dt.reportedInputPresent = reportedInputPresent;
      $dt.reportedInputTotal = reportedInputTotal;
      $dt.cacheReadTotal = cacheReadTotal;
      $dt.cacheWriteTotal = cacheWriteTotal;
      $dt.occupancyCoverage = occupancyCoverage;
      $dt.finalValue = finalValue;
      $dt.lastValue = lastValue;
      $dt.peakValue = peakValue;
      $dt.peakKey = peakKey;
      $dt.knownOccupancy = knownOccupancy;
      $dt.unknownOccupancy = unknownOccupancy;
      $dt.capacityCoverage = capacityCoverage;
      $dt.capacityValue = capacityValue;
      $dt.compositionPresent = compositionPresent;
      $dt.compositionTokens = compositionTokens;
      $dt.compactionCoverage = compactionCoverage;
      $dt.committedCount = committedCount;
      return $dt;
    }
    get is_Projection() { return this.$tag === 0; }
    get dtor_coverage() { return this.coverage; }
    get dtor_overflow() { return this.overflow; }
    get dtor_logicalRequests() { return this.logicalRequests; }
    get dtor_logicalRequestsCoverage() { return this.logicalRequestsCoverage; }
    get dtor_reportedInputPresent() { return this.reportedInputPresent; }
    get dtor_reportedInputTotal() { return this.reportedInputTotal; }
    get dtor_cacheReadTotal() { return this.cacheReadTotal; }
    get dtor_cacheWriteTotal() { return this.cacheWriteTotal; }
    get dtor_occupancyCoverage() { return this.occupancyCoverage; }
    get dtor_finalValue() { return this.finalValue; }
    get dtor_lastValue() { return this.lastValue; }
    get dtor_peakValue() { return this.peakValue; }
    get dtor_peakKey() { return this.peakKey; }
    get dtor_knownOccupancy() { return this.knownOccupancy; }
    get dtor_unknownOccupancy() { return this.unknownOccupancy; }
    get dtor_capacityCoverage() { return this.capacityCoverage; }
    get dtor_capacityValue() { return this.capacityValue; }
    get dtor_compositionPresent() { return this.compositionPresent; }
    get dtor_compositionTokens() { return this.compositionTokens; }
    get dtor_compactionCoverage() { return this.compactionCoverage; }
    get dtor_committedCount() { return this.committedCount; }
    toString() {
      if (this.$tag === 0) {
        return "Projection.Projection" + "(" + _dafny.toString(this.coverage) + ", " + _dafny.toString(this.overflow) + ", " + _dafny.toString(this.logicalRequests) + ", " + _dafny.toString(this.logicalRequestsCoverage) + ", " + _dafny.toString(this.reportedInputPresent) + ", " + _dafny.toString(this.reportedInputTotal) + ", " + _dafny.toString(this.cacheReadTotal) + ", " + _dafny.toString(this.cacheWriteTotal) + ", " + _dafny.toString(this.occupancyCoverage) + ", " + _dafny.toString(this.finalValue) + ", " + _dafny.toString(this.lastValue) + ", " + _dafny.toString(this.peakValue) + ", " + _dafny.toString(this.peakKey) + ", " + _dafny.toString(this.knownOccupancy) + ", " + _dafny.toString(this.unknownOccupancy) + ", " + _dafny.toString(this.capacityCoverage) + ", " + _dafny.toString(this.capacityValue) + ", " + _dafny.toString(this.compositionPresent) + ", " + _dafny.toString(this.compositionTokens) + ", " + _dafny.toString(this.compactionCoverage) + ", " + _dafny.toString(this.committedCount) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.coverage, other.coverage) && _dafny.areEqual(this.overflow, other.overflow) && _dafny.areEqual(this.logicalRequests, other.logicalRequests) && _dafny.areEqual(this.logicalRequestsCoverage, other.logicalRequestsCoverage) && this.reportedInputPresent === other.reportedInputPresent && _dafny.areEqual(this.reportedInputTotal, other.reportedInputTotal) && _dafny.areEqual(this.cacheReadTotal, other.cacheReadTotal) && _dafny.areEqual(this.cacheWriteTotal, other.cacheWriteTotal) && _dafny.areEqual(this.occupancyCoverage, other.occupancyCoverage) && _dafny.areEqual(this.finalValue, other.finalValue) && _dafny.areEqual(this.lastValue, other.lastValue) && _dafny.areEqual(this.peakValue, other.peakValue) && _dafny.areEqual(this.peakKey, other.peakKey) && _dafny.areEqual(this.knownOccupancy, other.knownOccupancy) && _dafny.areEqual(this.unknownOccupancy, other.unknownOccupancy) && _dafny.areEqual(this.capacityCoverage, other.capacityCoverage) && _dafny.areEqual(this.capacityValue, other.capacityValue) && this.compositionPresent === other.compositionPresent && _dafny.areEqual(this.compositionTokens, other.compositionTokens) && _dafny.areEqual(this.compactionCoverage, other.compactionCoverage) && _dafny.areEqual(this.committedCount, other.committedCount);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Projection.create_Projection(_module.Completeness.Default(), _dafny.ZERO, _dafny.ZERO, _module.Coverage.Default(), false, _dafny.ZERO, _dafny.ZERO, _dafny.ZERO, _module.Coverage.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _dafny.ZERO, _dafny.ZERO, _module.Coverage.Default(), _module.OptNat.Default(), false, _dafny.ZERO, _module.Coverage.Default(), _module.OptNat.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Projection.Default();
        }
      };
    }
  }

  $module.CutOut = class CutOut {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_CutOut(life, proj) {
      let $dt = new CutOut(0);
      $dt.life = life;
      $dt.proj = proj;
      return $dt;
    }
    get is_CutOut() { return this.$tag === 0; }
    get dtor_life() { return this.life; }
    get dtor_proj() { return this.proj; }
    toString() {
      if (this.$tag === 0) {
        return "CutOut.CutOut" + "(" + _dafny.toString(this.life) + ", " + _dafny.toString(this.proj) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.life, other.life) && _dafny.areEqual(this.proj, other.proj);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.CutOut.create_CutOut(_module.Lifecycle.Default(), _module.Projection.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return CutOut.Default();
        }
      };
    }
  }

  $module.Scan = class Scan {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Scan(known, denied, absent, contested, knownCapacity, unidentified, lastKnown, lastKnownModel, lastKnownCap, peak, peakKey, peakModel, peakCap, lastCapValue, lastCapModel) {
      let $dt = new Scan(0);
      $dt.known = known;
      $dt.denied = denied;
      $dt.absent = absent;
      $dt.contested = contested;
      $dt.knownCapacity = knownCapacity;
      $dt.unidentified = unidentified;
      $dt.lastKnown = lastKnown;
      $dt.lastKnownModel = lastKnownModel;
      $dt.lastKnownCap = lastKnownCap;
      $dt.peak = peak;
      $dt.peakKey = peakKey;
      $dt.peakModel = peakModel;
      $dt.peakCap = peakCap;
      $dt.lastCapValue = lastCapValue;
      $dt.lastCapModel = lastCapModel;
      return $dt;
    }
    get is_Scan() { return this.$tag === 0; }
    get dtor_known() { return this.known; }
    get dtor_denied() { return this.denied; }
    get dtor_absent() { return this.absent; }
    get dtor_contested() { return this.contested; }
    get dtor_knownCapacity() { return this.knownCapacity; }
    get dtor_unidentified() { return this.unidentified; }
    get dtor_lastKnown() { return this.lastKnown; }
    get dtor_lastKnownModel() { return this.lastKnownModel; }
    get dtor_lastKnownCap() { return this.lastKnownCap; }
    get dtor_peak() { return this.peak; }
    get dtor_peakKey() { return this.peakKey; }
    get dtor_peakModel() { return this.peakModel; }
    get dtor_peakCap() { return this.peakCap; }
    get dtor_lastCapValue() { return this.lastCapValue; }
    get dtor_lastCapModel() { return this.lastCapModel; }
    toString() {
      if (this.$tag === 0) {
        return "Scan.Scan" + "(" + _dafny.toString(this.known) + ", " + _dafny.toString(this.denied) + ", " + _dafny.toString(this.absent) + ", " + _dafny.toString(this.contested) + ", " + _dafny.toString(this.knownCapacity) + ", " + _dafny.toString(this.unidentified) + ", " + _dafny.toString(this.lastKnown) + ", " + _dafny.toString(this.lastKnownModel) + ", " + _dafny.toString(this.lastKnownCap) + ", " + _dafny.toString(this.peak) + ", " + _dafny.toString(this.peakKey) + ", " + _dafny.toString(this.peakModel) + ", " + _dafny.toString(this.peakCap) + ", " + _dafny.toString(this.lastCapValue) + ", " + _dafny.toString(this.lastCapModel) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.known, other.known) && _dafny.areEqual(this.denied, other.denied) && _dafny.areEqual(this.absent, other.absent) && this.contested === other.contested && _dafny.areEqual(this.knownCapacity, other.knownCapacity) && _dafny.areEqual(this.unidentified, other.unidentified) && _dafny.areEqual(this.lastKnown, other.lastKnown) && _dafny.areEqual(this.lastKnownModel, other.lastKnownModel) && _dafny.areEqual(this.lastKnownCap, other.lastKnownCap) && _dafny.areEqual(this.peak, other.peak) && _dafny.areEqual(this.peakKey, other.peakKey) && _dafny.areEqual(this.peakModel, other.peakModel) && _dafny.areEqual(this.peakCap, other.peakCap) && _dafny.areEqual(this.lastCapValue, other.lastCapValue) && _dafny.areEqual(this.lastCapModel, other.lastCapModel);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Scan.create_Scan(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO, false, _dafny.ZERO, _dafny.ZERO, _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default(), _module.OptNat.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Scan.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
