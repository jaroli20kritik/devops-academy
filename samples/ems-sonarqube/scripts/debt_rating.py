"""SonarQube maintainability rating ka hisaab (docs ka default grid, 30 min / line dev cost)."""
import sys

def rating(ratio):
    for limit, grade in [(0.05, "A"), (0.10, "B"), (0.20, "C"), (0.50, "D")]:
        if ratio < limit or (grade == "A" and ratio <= limit):
            return grade
    return "E"

def main(loc, debt_minutes, cost_per_line=30):
    ratio = debt_minutes / (cost_per_line * loc)
    print(f"LOC={loc} debt={debt_minutes} min ({debt_minutes/60/8:.1f} dev-days) "
          f"ratio={ratio*100:.2f}% rating={rating(ratio)}")

if __name__ == "__main__":
    main(int(sys.argv[1]), int(sys.argv[2]))
