// Dafny program ctx01c2.correspondence-harness.dfy compiled into JavaScript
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
    static EmitReg(name, step, reg, s) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("REG|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(step));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.ReportedCount(reg, s)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken(_module.__default.Complete(reg, s))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitSequenceRow(name, sequence, finalKnown, lost) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("SEQ|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber((sequence).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken(_module.__default.ReportedAvailable(sequence, finalKnown, lost))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitReadingRow(name, reading) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("RDG|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken(_module.__default.HasPercentage(reading))).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.ReadingPercentage(reading)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmitCheck(name, token, ok) {
      process.stdout.write((_dafny.Seq.UnicodeFromString("CHK|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((token).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|")).toVerbatimString(false));
      process.stdout.write((_module.__default.BoolToken(ok)).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      return;
    }
    static EmptyRegistry() {
      return _module.Registry.create_Registry(_dafny.Map.Empty.slice(), _dafny.Map.Empty.slice(), _dafny.Set.fromElements(), _dafny.Map.Empty.slice());
    };
    static EmitClosedAfterCacheEviction(name) {
      let _0_s;
      _0_s = new BigNumber(7);
      let _1_reg;
      _1_reg = _module.__default.EmptyRegistry();
      _1_reg = _module.__default.Authorise(_1_reg, _0_s, false);
      _module.__default.EmitReg(name, _dafny.ONE, _1_reg, _0_s);
      _1_reg = _module.__default.Admit(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(2), _1_reg, _0_s);
      _1_reg = _module.__default.Cut(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(3), _1_reg, _0_s);
      _1_reg = _module.__default.EvictCaches(_1_reg);
      _module.__default.EmitReg(name, new BigNumber(4), _1_reg, _0_s);
      let _2_before;
      _2_before = _module.__default.ReportedCount(_1_reg, _0_s);
      _1_reg = _module.__default.Admit(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(5), _1_reg, _0_s);
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("countConserved"), (_module.__default.ReportedCount(_1_reg, _0_s)).isEqualTo(_2_before));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("neverComplete"), !(_module.__default.Complete(_1_reg, _0_s)));
      return;
    }
    static EmitAuthBound(name) {
      let _0_reg;
      _0_reg = _module.__default.EmptyRegistry();
      let _1_i;
      _1_i = _dafny.ZERO;
      while ((new BigNumber(((_0_reg).dtor_auth).length)).isLessThan(_module.__default.AUTH__BOUND)) {
        _0_reg = _module.__default.Authorise(_0_reg, _1_i, false);
        _1_i = (_1_i).plus(_dafny.ONE);
      }
      process.stdout.write((_dafny.Seq.UnicodeFromString("CHK|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|authCount|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(new BigNumber(((_0_reg).dtor_auth).length)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("atBound"), (new BigNumber(((_0_reg).dtor_auth).length)).isEqualTo(_module.__default.AUTH__BOUND));
      return;
    }
    static EmitLostEvidence(name) {
      let _0_s;
      _0_s = new BigNumber(5);
      let _1_reg;
      _1_reg = _module.__default.EmptyRegistry();
      _1_reg = _module.__default.Authorise(_1_reg, _0_s, true);
      _module.__default.EmitReg(name, _dafny.ONE, _1_reg, _0_s);
      _1_reg = _module.__default.Admit(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(2), _1_reg, _0_s);
      _1_reg = _module.__default.EvictCaches(_1_reg);
      _module.__default.EmitReg(name, new BigNumber(3), _1_reg, _0_s);
      _1_reg = _module.__default.Admit(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(4), _1_reg, _0_s);
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("lossNeverComplete"), !(_module.__default.Complete(_1_reg, _0_s)));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("lossSurvivesEviction"), _module.__default.LostEvidence(_module.__default.EvictCaches(_1_reg), _0_s));
      return;
    }
    static EmitFreshIncarnation(name) {
      let _0_s;
      _0_s = new BigNumber(11);
      let _1_freshScope;
      _1_freshScope = new BigNumber(12);
      let _2_reg;
      _2_reg = _module.__default.EmptyRegistry();
      _2_reg = _module.__default.Authorise(_2_reg, _0_s, false);
      _2_reg = _module.__default.Admit(_2_reg, _0_s);
      _2_reg = _module.__default.Admit(_2_reg, _0_s);
      _module.__default.EmitReg(name, _dafny.ONE, _2_reg, _0_s);
      _2_reg = _module.__default.Authorise(_2_reg, _1_freshScope, false);
      _2_reg = _module.__default.Admit(_2_reg, _1_freshScope);
      _module.__default.EmitReg(name, new BigNumber(2), _2_reg, _1_freshScope);
      process.stdout.write((_dafny.Seq.UnicodeFromString("CHK|")).toVerbatimString(false));
      process.stdout.write((name).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("|freshCount|")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_module.__default.ReadCount(_2_reg, _1_freshScope)));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("foreignPreserved"), (_module.__default.ReadCount(_2_reg, _0_s)).isEqualTo(new BigNumber(2)));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("freshComplete"), _module.__default.Complete(_2_reg, _1_freshScope));
      return;
    }
    static EmitUnauthorised(name) {
      let _0_s;
      _0_s = new BigNumber(9);
      let _1_reg;
      _1_reg = _module.__default.EmptyRegistry();
      _module.__default.EmitReg(name, _dafny.ONE, _1_reg, _0_s);
      _1_reg = _module.__default.Admit(_1_reg, _0_s);
      _module.__default.EmitReg(name, new BigNumber(2), _1_reg, _0_s);
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("admitIsIdentity"), (_module.__default.ReadCount(_1_reg, _0_s)).isEqualTo(_dafny.ZERO));
      _module.__default.EmitCheck(name, _dafny.Seq.UnicodeFromString("neverComplete"), !(_module.__default.Complete(_1_reg, _0_s)));
      return;
    }
    static Main(__noArgsParameter) {
      _module.__default.EmitClosedAfterCacheEviction(_dafny.Seq.UnicodeFromString("C2Q01"));
      _module.__default.EmitAuthBound(_dafny.Seq.UnicodeFromString("C2Q02"));
      _module.__default.EmitLostEvidence(_dafny.Seq.UnicodeFromString("C2Q05"));
      _module.__default.EmitFreshIncarnation(_dafny.Seq.UnicodeFromString("C2Q06"));
      _module.__default.EmitUnauthorised(_dafny.Seq.UnicodeFromString("C2Q07"));
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q09"), _dafny.Seq.of(new BigNumber(100)), false, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q10"), _dafny.Seq.of(_dafny.ZERO), true, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q10"), _dafny.Seq.of(new BigNumber(100), new BigNumber(250)), true, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q10"), _dafny.Seq.of(new BigNumber(100), new BigNumber(250)), false, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q11"), _dafny.Seq.of(new BigNumber(5000), new BigNumber(10)), true, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q12"), _dafny.Seq.of(new BigNumber(100), new BigNumber(100), new BigNumber(250)), true, false);
      _module.__default.EmitSequenceRow(_dafny.Seq.UnicodeFromString("C2Q12"), _dafny.Seq.of(new BigNumber(100), new BigNumber(250), new BigNumber(100)), true, false);
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q13"), _module.OccupancyReading.create_OccupancyKnown(new BigNumber(90), new BigNumber(7), new BigNumber(500)));
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q14"), _module.OccupancyReading.create_OccupancyKnown(new BigNumber(90), new BigNumber(7), new BigNumber(500)));
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q14"), _module.OccupancyReading.create_OccupancyKnown(new BigNumber(90), new BigNumber(7), new BigNumber(1000)));
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q15"), _module.OccupancyReading.create_OccupancyKnown(new BigNumber(90), new BigNumber(7), _dafny.ZERO));
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q15"), _module.OccupancyReading.create_OccupancyUnknown());
      _module.__default.EmitReadingRow(_dafny.Seq.UnicodeFromString("C2Q16"), _module.OccupancyReading.create_OccupancyKnown(new BigNumber(600), new BigNumber(7), new BigNumber(500)));
      return;
    }
    static IsAuthorised(reg, s) {
      return (((reg).dtor_auth).contains(s)) && ((((reg).dtor_auth).get(s)).is_Authorised);
    };
    static LostEvidence(reg, s) {
      return (_module.__default.IsAuthorised(reg, s)) && ((((reg).dtor_auth).get(s)).dtor_lostEvidence);
    };
    static Authorise(reg, s, lost) {
      let _0_dt__update__tmp_h0 = reg;
      let _1_dt__update_hauth_h0 = ((reg).dtor_auth).update(s, _module.Authority.create_Authorised(lost));
      return _module.Registry.create_Registry((_0_dt__update__tmp_h0).dtor_requests, _1_dt__update_hauth_h0, (_0_dt__update__tmp_h0).dtor_retired, (_0_dt__update__tmp_h0).dtor_snapshots);
    };
    static Close(auth, s) {
      return (auth).Subtract(_dafny.Set.fromElements(s));
    };
    static Admit(reg, s) {
      if (_module.__default.IsAuthorised(reg, s)) {
        if (((reg).dtor_requests).contains(s)) {
          let _0_dt__update__tmp_h0 = reg;
          let _1_dt__update_hrequests_h0 = ((reg).dtor_requests).update(s, (((reg).dtor_requests).get(s)).plus(_dafny.ONE));
          return _module.Registry.create_Registry(_1_dt__update_hrequests_h0, (_0_dt__update__tmp_h0).dtor_auth, (_0_dt__update__tmp_h0).dtor_retired, (_0_dt__update__tmp_h0).dtor_snapshots);
        } else {
          let _2_dt__update__tmp_h1 = reg;
          let _3_dt__update_hrequests_h1 = ((reg).dtor_requests).update(s, _dafny.ONE);
          return _module.Registry.create_Registry(_3_dt__update_hrequests_h1, (_2_dt__update__tmp_h1).dtor_auth, (_2_dt__update__tmp_h1).dtor_retired, (_2_dt__update__tmp_h1).dtor_snapshots);
        }
      } else {
        return reg;
      }
    };
    static Cut(reg, s) {
      let _0_frozen = ((((reg).dtor_requests).contains(s)) ? (((reg).dtor_requests).get(s)) : (_dafny.ZERO));
      let _1_dt__update__tmp_h0 = reg;
      let _2_dt__update_hsnapshots_h0 = ((reg).dtor_snapshots).update(s, _0_frozen);
      let _3_dt__update_hretired_h0 = ((reg).dtor_retired).Union(_dafny.Set.fromElements(s));
      let _4_dt__update_hauth_h0 = _module.__default.Close((reg).dtor_auth, s);
      return _module.Registry.create_Registry((_1_dt__update__tmp_h0).dtor_requests, _4_dt__update_hauth_h0, _3_dt__update_hretired_h0, _2_dt__update_hsnapshots_h0);
    };
    static MarkAllLost(auth) {
      return function () {
        let _coll0 = new _dafny.Map();
        for (const _compr_0 of (auth).Keys.Elements) {
          let _0_s = _compr_0;
          if (_System.nat._Is(_0_s)) {
            if ((auth).contains(_0_s)) {
              _coll0.push([_0_s,((((auth).get(_0_s)).is_Authorised) ? (_module.Authority.create_Authorised(true)) : ((auth).get(_0_s)))]);
            }
          }
        }
        return _coll0;
      }();
    };
    static EvictCaches(reg) {
      let _0_dt__update__tmp_h0 = reg;
      let _1_dt__update_hauth_h0 = _module.__default.MarkAllLost((reg).dtor_auth);
      let _2_dt__update_hrequests_h0 = _dafny.Map.Empty.slice();
      let _3_dt__update_hsnapshots_h0 = _dafny.Map.Empty.slice();
      let _4_dt__update_hretired_h0 = _dafny.Set.fromElements();
      return _module.Registry.create_Registry(_2_dt__update_hrequests_h0, _1_dt__update_hauth_h0, _4_dt__update_hretired_h0, _3_dt__update_hsnapshots_h0);
    };
    static ReadCount(reg, s) {
      if (((reg).dtor_requests).contains(s)) {
        return ((reg).dtor_requests).get(s);
      } else {
        return _dafny.ZERO;
      }
    };
    static ReportedCount(reg, s) {
      if (((reg).dtor_snapshots).contains(s)) {
        return ((reg).dtor_snapshots).get(s);
      } else if (_module.__default.IsAuthorised(reg, s)) {
        return _module.__default.ReadCount(reg, s);
      } else {
        return _dafny.ZERO;
      }
    };
    static Complete(reg, s) {
      return (((_module.__default.IsAuthorised(reg, s)) && (!((((reg).dtor_auth).get(s)).dtor_lostEvidence))) && (((reg).dtor_requests).contains(s))) && ((_dafny.ZERO).isLessThan(((reg).dtor_requests).get(s)));
    };
    static Decreased(sequence) {
      return _dafny.Quantifier(_dafny.IntegerRange(_dafny.ZERO, (new BigNumber((sequence).length)).minus(_dafny.ONE)), false, function (_exists_var_0) {
        let _0_i = _exists_var_0;
        return (((_dafny.ZERO).isLessThanOrEqualTo(_0_i)) && ((_0_i).isLessThan((new BigNumber((sequence).length)).minus(_dafny.ONE)))) && (((sequence)[(_0_i).plus(_dafny.ONE)]).isLessThan((sequence)[_0_i]));
      });
    };
    static ReportedAvailable(sequence, finalKnown, lost) {
      return ((((_dafny.ZERO).isLessThan(new BigNumber((sequence).length))) && (finalKnown)) && (!(_module.__default.Decreased(sequence)))) && (!(lost));
    };
    static Percentage(value, denominator) {
      if ((denominator).isEqualTo(_dafny.ZERO)) {
        return _dafny.ZERO;
      } else {
        return ((_dafny.EuclideanDivision(value, denominator)).multipliedBy(new BigNumber(100))).plus(_dafny.EuclideanDivision(((value).mod(denominator)).multipliedBy(new BigNumber(100)), denominator));
      }
    };
    static HasPercentage(reading) {
      return ((reading).is_OccupancyKnown) && ((_dafny.ZERO).isLessThan((reading).dtor_denominator));
    };
    static ReadingPercentage(reading) {
      let _source0 = reading;
      {
        if (_source0.is_OccupancyKnown) {
          let _0_v = (_source0).value;
          let _1_m = (_source0).model;
          let _2_d = (_source0).denominator;
          if ((_dafny.ZERO).isLessThan(_2_d)) {
            return _module.__default.Percentage(_0_v, _2_d);
          } else {
            return _dafny.ZERO;
          }
        }
      }
      {
        return _dafny.ZERO;
      }
    };
    static get AUTH__BOUND() {
      return new BigNumber(4096);
    };
    static get RETIRED__BOUND() {
      return new BigNumber(1024);
    };
    static get SNAPSHOT__BOUND() {
      return new BigNumber(256);
    };
  };

  $module.Authority = class Authority {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Unauthorised() {
      let $dt = new Authority(0);
      return $dt;
    }
    static create_Authorised(lostEvidence) {
      let $dt = new Authority(1);
      $dt.lostEvidence = lostEvidence;
      return $dt;
    }
    get is_Unauthorised() { return this.$tag === 0; }
    get is_Authorised() { return this.$tag === 1; }
    get dtor_lostEvidence() { return this.lostEvidence; }
    toString() {
      if (this.$tag === 0) {
        return "Authority.Unauthorised";
      } else if (this.$tag === 1) {
        return "Authority.Authorised" + "(" + _dafny.toString(this.lostEvidence) + ")";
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
        return other.$tag === 1 && this.lostEvidence === other.lostEvidence;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Authority.create_Unauthorised();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Authority.Default();
        }
      };
    }
  }

  $module.Registry = class Registry {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Registry(requests, auth, retired, snapshots) {
      let $dt = new Registry(0);
      $dt.requests = requests;
      $dt.auth = auth;
      $dt.retired = retired;
      $dt.snapshots = snapshots;
      return $dt;
    }
    get is_Registry() { return this.$tag === 0; }
    get dtor_requests() { return this.requests; }
    get dtor_auth() { return this.auth; }
    get dtor_retired() { return this.retired; }
    get dtor_snapshots() { return this.snapshots; }
    toString() {
      if (this.$tag === 0) {
        return "Registry.Registry" + "(" + _dafny.toString(this.requests) + ", " + _dafny.toString(this.auth) + ", " + _dafny.toString(this.retired) + ", " + _dafny.toString(this.snapshots) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.requests, other.requests) && _dafny.areEqual(this.auth, other.auth) && _dafny.areEqual(this.retired, other.retired) && _dafny.areEqual(this.snapshots, other.snapshots);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.Registry.create_Registry(_dafny.Map.Empty, _dafny.Map.Empty, _dafny.Set.Empty, _dafny.Map.Empty);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Registry.Default();
        }
      };
    }
  }

  $module.OccupancyReading = class OccupancyReading {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_OccupancyKnown(value, model, denominator) {
      let $dt = new OccupancyReading(0);
      $dt.value = value;
      $dt.model = model;
      $dt.denominator = denominator;
      return $dt;
    }
    static create_OccupancyUnknown() {
      let $dt = new OccupancyReading(1);
      return $dt;
    }
    get is_OccupancyKnown() { return this.$tag === 0; }
    get is_OccupancyUnknown() { return this.$tag === 1; }
    get dtor_value() { return this.value; }
    get dtor_model() { return this.model; }
    get dtor_denominator() { return this.denominator; }
    toString() {
      if (this.$tag === 0) {
        return "OccupancyReading.OccupancyKnown" + "(" + _dafny.toString(this.value) + ", " + _dafny.toString(this.model) + ", " + _dafny.toString(this.denominator) + ")";
      } else if (this.$tag === 1) {
        return "OccupancyReading.OccupancyUnknown";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.value, other.value) && _dafny.areEqual(this.model, other.model) && _dafny.areEqual(this.denominator, other.denominator);
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return _module.OccupancyReading.create_OccupancyKnown(_dafny.ZERO, _dafny.ZERO, _dafny.ZERO);
    }
    static Rtd() {
      return class {
        static get Default() {
          return OccupancyReading.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => _module.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
