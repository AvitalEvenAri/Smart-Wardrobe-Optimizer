import os

from colorama import Fore, Style, init
from dotenv import load_dotenv

from models import ClothingItem, rating
from storage import StorageError
from wardrobe_manager import Wardrobe
from weather_service import WeatherService


def display_menu():
    """Shows the main menu to the user."""
    print(Fore.CYAN + Style.BRIGHT + "\n--- My Smart Wardrobe (Engineering Edition) ---")
    print(f"{Fore.YELLOW}1.{Fore.WHITE} Add a new item")
    print(f"{Fore.YELLOW}2.{Fore.WHITE} Get an outfit suggestion (Personalized)")
    print(f"{Fore.YELLOW}3.{Fore.WHITE} Show all items")
    print(f"{Fore.YELLOW}4.{Fore.WHITE} Remove an item")
    print(f"{Fore.YELLOW}5.{Fore.WHITE} Plan a trip (Constraint-based Packing)")
    print(f"{Fore.YELLOW}6.{Fore.WHITE} Wardrobe Analytics")
    print(f"{Fore.RED}7.{Fore.WHITE} Exit")
    return input(Fore.GREEN + "Choose an option: " + Style.RESET_ALL)


def ask_rating(label):
    return rating(int(input(f"{label} (1-5): ")))


def add(wardrobe):
    item = ClothingItem(
        input("Item name: ").strip(),
        input("Category (Top/Bottom): "),
        input("Color: ").strip(),
        ask_rating("Weather suitability"),
        ask_rating("Formal level"),
    )
    wardrobe.add_item(item)
    print(f"Added {item.name} to your wardrobe.")


def remove(wardrobe):
    matches = wardrobe.matching_names(input("Enter the name of the item to remove: "))
    if not matches:
        print("Item not found.")
        return
    if len(matches) == 1:
        item = matches[0]
    else:
        for i, match in enumerate(matches, 1):
            print(f"{i}. {match}")
        choice = int(input("Choose one item (0 to cancel): "))
        if choice == 0:
            return
        if not 1 <= choice <= len(matches):
            raise ValueError
        item = matches[choice - 1]
    wardrobe.remove_by_id(item.id)
    print(f"Removed '{item.name}' from your wardrobe.")


def suggest(wardrobe, weather):
    city = input("Enter city: ")
    score = weather.get_weather_score(city)
    if score is None:
        print("Weather unavailable. You can choose a weather score manually.")
        score = ask_rating("Weather score")
    outfit = wardrobe.suggest_outfit(score, ask_rating("Formal level"))
    if not outfit:
        print(Fore.RED + "No suitable items found in your wardrobe.")
        return
    top, bottom = outfit
    print(Fore.MAGENTA + Style.BRIGHT + "\nSuggested Outfit:")
    print(f"Top:    {top}\nBottom: {bottom}")
    while True:
        feedback = input("Did you like this suggestion? (y/n, Enter to skip): ").strip().lower()
        if not feedback:
            return
        if feedback in ("y", "n"):
            wardrobe.rate_outfit(outfit, feedback == "y")
            print(Fore.GREEN + "Preferences updated.")
            return


def travel(wardrobe, weather):
    city = input("Destination city: ").strip()
    days = ask_rating("Duration in days")
    formal = ask_rating("Formality")
    capacity = int(input("Suitcase capacity: "))
    if not city or capacity <= 0:
        raise ValueError
    scores = weather.get_forecast_scores(city, days)
    if not scores:
        print("Complete forecast unavailable. Enter your own estimates.")
        scores = [ask_rating(f"Day {d} weather score") for d in range(1, days + 1)]
        source = "Manual estimates"
    else:
        source = "Forecast samples at 24-hour intervals"
    packed, schedule, savings, used = wardrobe.plan_packing_list(scores, formal, capacity)
    print(Fore.BLUE + Style.BRIGHT + f"\n--- Packing List for {city} ---")
    print(f"{source}\nUsed Capacity: {used}/{capacity}")
    if not packed:
        print(Fore.RED + "No items were packed. Check constraints.")
    for item in packed:
        print(f"- {item}")
    print(Fore.YELLOW + "\n--- Daily Outfit Schedule ---")
    for entry in schedule:
        print(entry)
    print(f"Space saved by reuse on covered days: {savings:.1f}%")
    if used == capacity:
        print(Fore.RED + "Warning: Suitcase at maximum capacity!")


def run(wardrobe, weather):
    while True:
        try:
            choice = display_menu()
            if choice == "1":
                add(wardrobe)
            elif choice == "2":
                suggest(wardrobe, weather)
            elif choice == "3":
                print(Fore.BLUE + Style.BRIGHT + "\n--- Current Wardrobe ---")
                if not wardrobe.items:
                    print("Your wardrobe is empty.")
                for item in wardrobe.items:
                    print(item)
            elif choice == "4":
                remove(wardrobe)
            elif choice == "5":
                travel(wardrobe, weather)
            elif choice == "6":
                print(Fore.CYAN + wardrobe.get_wardrobe_analytics())
            elif choice == "7":
                print(Fore.RED + "Closing My Smart Wardrobe. Stay Stylish!")
                return
            else:
                print("Choose an option from 1 to 7.")
        except ValueError:
            print(Fore.RED + "Invalid input. Check the fields and ranges.")


def main():
    init(autoreset=True)
    load_dotenv()
    try:
        run(Wardrobe(), WeatherService(os.getenv("OPENWEATHER_API_KEY")))
    except StorageError as exc:
        print(Fore.RED + str(exc))
        return 1
    except (EOFError, KeyboardInterrupt):
        print("\nClosing My Smart Wardrobe.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
