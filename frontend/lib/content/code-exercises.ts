export type CodeExercise = {
  id: string;
  topic_id: string;
  title: string;
  prompt: string;
  starter: string;
  tests: string;
  project?: true;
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

const expenseStarter = `def add_expense(expenses, category, amount):
    pass

def total_by_category(expenses):
    pass

def largest_category(expenses):
    pass

def summarize(expenses):
    pass
`;

const addExpenseChecks = `
cart = []
updated_cart = add_expense(cart, "food", 25)
_eq("append the first expense", updated_cart, [("food", 25)])
_eq("return the same list", updated_cart is cart, True)
_eq("add to the same list", cart, [("food", 25)])
_eq("append a second expense", add_expense(cart, "books", 10), [("food", 25), ("books", 10)])
_raises("reject zero", lambda: add_expense(cart, "food", 0), ValueError)
_raises("reject a fractional amount", lambda: add_expense(cart, "food", 1.5), ValueError)
`;

const totalsChecks = `
totals = total_by_category([("food", 3), ("books", 10), ("food", 15)])
_eq("combine repeated categories", totals, {"food": 18, "books": 10})
_eq("keep categories in first-appearance order", list(totals) if isinstance(totals, dict) else None, ["food", "books"])
_eq("a single expense", total_by_category([("food", 1)]), {"food": 1})
_eq("empty totals", total_by_category([]), {})
`;

const largestChecks = `
_eq("use the category total", largest_category([("food", 3), ("books", 10), ("food", 15)]), "food")
_eq("break ties by first appearance", largest_category([("food", 3), ("books", 3)]), "food")
_eq("single category", largest_category([("books", 3)]), "books")
_raises("no categories", lambda: largest_category([]), ValueError)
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
  {
    id: "count-words",
    topic_id: "MOD_003_01",
    title: "Count words with a dictionary",
    prompt: "Count lowercase words in text. A word is a run of ASCII letters. Return a dictionary, or raise ValueError if text is not a string.",
    starter: "def count_words(text):\n    pass\n",
    tests: `
_eq("matching ignores case", count_words("Dog dog CAT"), {"dog": 2, "cat": 1})
_eq("punctuation separates words", count_words("cat,dog-cat"), {"cat": 2, "dog": 1})
_eq("empty text", count_words(""), {})
_raises("not text", lambda: count_words(None), ValueError)
`,
  },
  {
    id: "queue-dequeue",
    topic_id: "MOD_003_03",
    title: "Take the next item from a queue",
    prompt: "Complete dequeue so it removes and returns the earliest item added. Raise IndexError if the queue is empty.",
    starter: `class Queue:
    def __init__(self):
        self.items = []

    def enqueue(self, item):
        self.items.append(item)

    def dequeue(self):
        pass
`,
    tests: `
q = Queue()
_raises("empty queue", q.dequeue, IndexError)
q.enqueue("first")
q.enqueue("second")
_eq("first in, first out", q.dequeue(), "first")
q.enqueue("third")
_eq("new arrivals wait their turn", q.dequeue(), "second")
_eq("last item", q.dequeue(), "third")
`,
  },
  {
    id: "summarise-sales",
    topic_id: "MOD_004_02",
    title: "Summarise sales by category",
    prompt: "For a list of (category, amount) pairs, return a dictionary of totals. Ignore negative amounts. Raise ValueError if a category is empty.",
    starter: "def total_by_category(records):\n    pass\n",
    tests: `
_eq("merge matching categories", total_by_category([("books", 7), ("food", 9), ("books", 3)]), {"books": 10, "food": 9})
_eq("ignore a negative entry", total_by_category([("books", -4), ("food", 0)]), {"food": 0})
_eq("no records", total_by_category([]), {})
_raises("missing category", lambda: total_by_category([("", 5)]), ValueError)
`,
  },
  {
    id: "clean-scores",
    topic_id: "MOD_004_01",
    title: "Clean a list of scores",
    prompt: "Return a new list: keep only int and float values (excluding booleans and non-finite values), clamp to 0–100, and round to the nearest integer using Python's round. Raise ValueError if scores is not a list.",
    starter: "def clean_scores(scores):\n    pass\n",
    tests: `
_eq("drop missing and text values", clean_scores([None, "42", True, 60.6]), [61])
_eq("clamp outliers", clean_scores([-5, 150, float("inf")]), [0, 100])
_eq("empty input", clean_scores([]), [])
_raises("not a list", lambda: clean_scores(None), ValueError)
`,
  },
  {
    id: "train-test-split",
    topic_id: "MOD_004_05",
    title: "Split rows into training and test sets",
    prompt: "Shuffle indices from 0 through n−1 with random.Random(seed).shuffle. Return (train, test) as lists, with the last max(1, n // 5) shuffled indices in test. Raise ValueError if n is below 2.",
    starter: "import random\n\ndef split_indices(n, seed):\n    pass\n",
    tests: `
_eq("smallest valid split", split_indices(2, 0), ([0], [1]))
_eq("reproducible order", split_indices(5, 0), ([2, 1, 0, 4], [3]))
_eq("all indices used once", bool(split_indices(10, 9)) and sorted(sum(split_indices(10, 9), [])), list(range(10)))
_raises("not enough rows", lambda: split_indices(1, 0), ValueError)
`,
  },
  {
    id: "accuracy-at-threshold",
    topic_id: "MOD_004_04",
    title: "Measure classification accuracy",
    prompt: "Treat a score greater than or equal to threshold as prediction 1 and the rest as 0. Return the fraction matching the labels. Raise ValueError for empty input or different lengths.",
    starter: "def accuracy(scores, labels, threshold):\n    pass\n",
    tests: `
_eq("all correct including equality", accuracy([0.3, 0.5, 0.7], [0, 1, 1], 0.5), 1.0)
_eq("one of two correct", accuracy([0.2, 0.8], [0, 0], 0.5), 0.5)
_raises("empty evaluation", lambda: accuracy([], [], 0.5), ValueError)
_raises("length mismatch", lambda: accuracy([0.5], [], 0.5), ValueError)
`,
  },
  {
    id: "euler-step",
    topic_id: "NUM_02",
    title: "Take one Euler step",
    prompt: "Given dy/dx = f(x, y), return y + h × f(x, y). Raise ValueError when the step size h is zero or negative.",
    starter: "def euler_step(f, x, y, h):\n    pass\n",
    tests: `
_eq("constant slope", euler_step(lambda x, y: 3, 0, 5, 0.5), 6.5)
_eq("slope uses both coordinates", euler_step(lambda x, y: x - y, 2, 8, 0.25), 6.5)
_eq("zero slope", euler_step(lambda x, y: 0, 0, -3, 1), -3)
_raises("invalid step size", lambda: euler_step(lambda x, y: 0, 0, 0, 0), ValueError)
`,
  },
  {
    id: "binary-search",
    topic_id: "MOD_001_08",
    title: "Find a value using binary search",
    prompt: "Find target in a sorted list of distinct integers by repeatedly halving the search interval. Return its zero-based index or raise ValueError if absent.",
    starter: "def binary_search(values, target):\n    pass\n",
    tests: `
_eq("middle value", binary_search([2, 4, 8, 16, 32], 8), 2)
_eq("first value", binary_search([-2, 1, 9, 30], -2), 0)
_eq("last value", binary_search([1, 3, 9, 12], 12), 3)
_raises("absent value", lambda: binary_search([1, 3, 9], 5), ValueError)
_raises("empty input", lambda: binary_search([], 5), ValueError)
`,
  },
  {
    id: "capstone-dev-1",
    topic_id: "MOD_001_03",
    project: true,
    title: "Add an expense",
    prompt: "Implement add_expense. Append (category, amount) to the given list and return that list. Amount must be a positive integer in rupees; raise ValueError otherwise. Leave the other functions for later stages.",
    starter: expenseStarter,
    tests: addExpenseChecks,
  },
  {
    id: "capstone-dev-2",
    topic_id: "MOD_003_01",
    project: true,
    title: "Total each category",
    prompt: "Implement total_by_category. Return a dictionary mapping each category to its total amount, in first-appearance order. An empty list gives an empty dictionary.",
    starter: expenseStarter,
    tests: totalsChecks,
  },
  {
    id: "capstone-dev-3",
    topic_id: "MOD_001_04",
    project: true,
    title: "Find the largest category",
    prompt: "Implement largest_category using total_by_category. Return the category with the highest total; if tied, use the first one in the list. Raise ValueError when there are no expenses.",
    starter: expenseStarter,
    tests: largestChecks,
  },
  {
    id: "capstone-dev-4",
    topic_id: "MOD_001_07",
    project: true,
    title: "Write a report and download the program",
    prompt: "Implement summarize using the functions you've written. Return three lines with no trailing newline: Total: X, Top category: Y (Z), Transactions: N. For an empty list, the top category line is Top category: none (0).",
    starter: expenseStarter,
    tests: `
${addExpenseChecks}${totalsChecks}${largestChecks}
_eq("three-line report", summarize([("food", 10), ("books", 5), ("food", 2)]), "Total: 17\\nTop category: food (12)\\nTransactions: 3")
_eq("empty report", summarize([]), "Total: 0\\nTop category: none (0)\\nTransactions: 0")
`,
  },
];

export function codeExerciseFor(topicId: string): CodeExercise | undefined {
  return CODE_EXERCISES.find((e) => !e.project && e.topic_id === topicId);
}
