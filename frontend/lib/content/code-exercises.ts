export type CodeExercise = {
  id: string;
  topic_id: string;
  title: string;
  prompt: string;
  starter: string;
  tests: string;
};

export const CHECK_PREAMBLE = `
_failures = []

def _eq(label, got, want):
    if got == want:
        print("PASS", label)
    else:
        _failures.append(label)
        print("FAIL", label, "- got", repr(got), "want", repr(want))

def _raises(label, fn, exc):
    try:
        fn()
    except exc:
        print("PASS", label)
    except Exception as e:
        _failures.append(label)
        print("FAIL", label, "- raised", type(e).__name__, "want", exc.__name__)
    else:
        _failures.append(label)
        print("FAIL", label, "- did not raise", exc.__name__)
`;

export const CHECK_SUMMARY = `
print("ALL PASS" if not _failures else "NOT YET - " + str(len(_failures)) + " check(s) failed")
`;

export const CODE_EXERCISES: readonly CodeExercise[] = [
  {
    id: "withdraw",
    topic_id: "MOD_001_01",
    title: "Write withdraw(balance, amount)",
    prompt: "Reject negative amounts and amounts larger than the balance by raising ValueError. Otherwise return the new balance.",
    starter: `def withdraw(balance, amount):
    # Return the new balance, or raise ValueError.
    pass
`,
    tests: `
_eq("3000 withdrawn from 10000", withdraw(10000, 3000), 7000)
_eq("withdrawing everything", withdraw(10000, 10000), 0)
_raises("more than the balance", lambda: withdraw(10000, 10001), ValueError)
_raises("a negative amount", lambda: withdraw(10000, -1), ValueError)
`,
  },
  {
    id: "distinction",
    topic_id: "MOD_001_02",
    title: "Write distinction(score)",
    prompt: 'Return "distinction" for 75 to 100, "pass" for 40 to 74, and "fail" below 40. Raise ValueError for scores outside 0 to 100 or non-integer scores.',
    starter: `def distinction(score):
    # 75-100: "distinction" - 40-74: "pass" - below 40: "fail"
    pass
`,
    tests: `
_eq("100 is a distinction", distinction(100), "distinction")
_eq("75 is a distinction", distinction(75), "distinction")
_eq("74 is a pass", distinction(74), "pass")
_eq("40 is a pass", distinction(40), "pass")
_eq("39 is a fail", distinction(39), "fail")
_raises("below zero", lambda: distinction(-1), ValueError)
_raises("above 100", lambda: distinction(101), ValueError)
_raises("a fractional score", lambda: distinction(40.5), ValueError)
`,
  },
  {
    id: "stack-peek",
    topic_id: "MOD_001_05",
    title: "Add peek() to the stack",
    prompt: "peek returns the top item without removing it, and raises IndexError on an empty stack. Change only peek; push and pop already work.",
    starter: `class Stack:
    def __init__(self):
        self._items = []

    def push(self, item):
        self._items.append(item)

    def pop(self):
        if not self._items:
            raise IndexError("pop from empty stack")
        return self._items.pop()

    def peek(self):
        # Return the top item without removing it.
        pass
`,
    tests: `
s = Stack()
_raises("peek on an empty stack", lambda: s.peek(), IndexError)
s.push(10)
s.push(20)
_eq("peek shows the top", s.peek(), 20)
_eq("peek does not remove it", s.peek(), 20)
_eq("pop after peeking", s.pop(), 20)
_eq("the next item is underneath", s.peek(), 10)
`,
  },
  {
    id: "factorial",
    topic_id: "MOD_001_06",
    title: "Write factorial(n) with a loop",
    prompt: "Compute n! for n >= 0 with a loop (0! is 1). Raise ValueError for negative or non-integer n.",
    starter: `def factorial(n):
    # Compute the factorial of n with a loop.
    pass
`,
    tests: `
_eq("0! is 1", factorial(0), 1)
_eq("1! is 1", factorial(1), 1)
_eq("5! is 120", factorial(5), 120)
_eq("6! is 720", factorial(6), 720)
_raises("a negative n", lambda: factorial(-1), ValueError)
_raises("a fractional n", lambda: factorial(2.5), ValueError)
`,
  },
];

export function codeExerciseFor(topicId: string): CodeExercise | undefined {
  return CODE_EXERCISES.find((e) => e.topic_id === topicId);
}
