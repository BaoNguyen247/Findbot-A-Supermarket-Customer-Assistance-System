# Findbot - Intelligent Support Robot for Supermarkets

Findbot is an intelligent support robot designed specifically for large supermarkets, addressing key challenges in customer assistance and store management. This project combines robot hardware with a web management application to enhance the shopping experience and improve operational efficiency. As an open-source initiative, we welcome contributions—see [Contributing Guidelines](#contributing-guidelines) for details.

**Current Date**: September 09, 2025

## Project Overview
Findbot is deployed in strategic locations (e.g., main entrance, near checkout counters) with a compact, cute design to attract customers of all ages. It guides customers to products quickly and supports supermarket staff with real-time management tools. This README outlines solutions to four critical problems identified in supermarket operations.

## Problems and Solutions

### Problem 1: Recognizing Product Keywords from Customers
**Description**: Customers often struggle to articulate product names accurately, leading to delays in locating items. Manual keyword recognition by staff is time-consuming and error-prone.

**Solution**: The system employs a **natural language processing (NLP)-based architecture** to recognize product keywords from customer input (voice or text). The architecture includes:
- **Input Layer**: I2S Microphone on EFR32xG26 Devkit.
- **NLP Engine**: Use a Keyspotting Item model in Vietnamese.
- **Mapping Module**: Mat.
- **Output Layer**: Sends guidance instructions to the robot or web app.

![NLP Architecture Diagram](/resources/Image/1.png)

### Problem 2: Guiding Customers to Product Locations
**Description**: Customers often have difficulty finding products in large supermarkets, especially when layouts change or new items are added.

**Solution**: The robot uses a **dynamic pathfinding algorithm** to guide customers to the exact location of products. The system integrates:
- **Mapping System**: Real-time supermarket map updates.
- **Pathfinding Algorithm**: Enhanced A* algorithm for optimal routing.
- **User Interface**: Visual and audio instructions for customers.

![Pathfinding System Diagram](/resources/Image/2.png)

### Problem 3: Real-Time Inventory and Staff Support
**Description**: Staff need up-to-date information on inventory and customer requests to provide efficient service and restock shelves promptly.

**Solution**: The web management application provides **real-time inventory tracking** and staff notifications. Features include:
- **Inventory Dashboard**: Live updates on stock levels.
- **Request Management**: Staff receive alerts for customer requests.
- **Data Analytics**: Trends and reports for store management.

![Inventory Dashboard Example](/resources/Image/3.png)

### Problem 4: System Integration and Scalability
**Description**: Integrating robot hardware, web applications, and supermarket systems can be complex, especially when scaling to multiple locations.

**Solution**: The project uses a **modular architecture** for easy integration and scalability. Key components:
- **API Layer**: Standardized communication between robot and web app.
- **Modular Hardware**: Plug-and-play design for rapid deployment.
- **Cloud Support**: Centralized management for multiple supermarkets.

![System Integration Diagram](/resources/Image/4.png)