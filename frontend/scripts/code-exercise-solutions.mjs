export const solutions = {
  withdraw: `def withdraw(balance, amount):
    if amount < 0 or amount > balance:
        raise ValueError("invalid amount")
    return balance - amount`,
  distinction: `def distinction(score):
    if type(score) is not int or not 0 <= score <= 100:
        raise ValueError("invalid score")
    if score >= 75:
        return "distinction"
    return "pass" if score >= 40 else "fail"`,
  "stack-peek": `class Stack:
    def __init__(self):
        self._items = []
    def push(self, item):
        self._items.append(item)
    def pop(self):
        return self._items.pop()
    def peek(self):
        return self._items[-1]`,
  factorial: `def factorial(n):
    if type(n) is not int or n < 0:
        raise ValueError("invalid count")
    result = 1
    for value in range(2, n + 1):
        result *= value
    return result`,
};
